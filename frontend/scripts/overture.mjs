// The padel clubs, gyms and pools that OpenStreetMap does not have, and how to reach the
// places of every type, from Overture Maps: mostly the pages that businesses keep on
// Facebook. Used by build-places.mjs.
//
// Only adds places of these types: for the others, too many are filed under the wrong one.
import { zstdDecompressSync } from "node:zlib";
import * as turf from "@turf/turf";
import { asyncBufferFromUrl, parquetMetadataAsync, parquetReadObjects } from "hyparquet";
import { clean, detailsFile, phoneOf, positionOf, webOf } from "./details.mjs";

const BUCKET = "https://overturemaps-us-west-2.s3.amazonaws.com";
const compressors = { ZSTD: (input) => zstdDecompressSync(input) };

// Without accents, capitals or punctuation: "L'Orange Bleue" is "l orange bleue".
const plain = (name) =>
  (name ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

// Most of the pools above are also in OpenStreetMap, but only half of those below.
const MIN_CONFIDENCE = 0.8;
const NOT_FOR_SPORT = ["services_and_business", "shopping", "food_and_drink", "health_care", "education"];

const PADEL = /padel(istes)?\b/;
const GYM =
  /fitness|fit\b|crossfit|salle de sport|muscul|keep ?cool|neoness|on air|magic form|orange bleue|curves|hyrox|bodyhit|\bcmg\b|moving/;
// Sports halls, gymnastics, equipment.
const NOT_GYM = /gymnas|coach|association|danse|boutique/;
const POOL = /\bpiscine\b|aqua|nautique/;
const NOT_POOL = /natation|club|^as |bike|gym|plongee|\bspa\b/;

// The licence of Foursquare asks for more than the others.
const isReliable = ({ confidence, status, source }) =>
  confidence >= MIN_CONFIDENCE && ["open", null].includes(status) && source !== "Foursquare";

// "padel", "gym", "pool" or null. `categories` goes from the widest to the most precise.
export function typeOf(place) {
  if (!isReliable(place)) return null;
  const { name, categories, source } = place;
  const text = plain(name);
  if (PADEL.test(text) && !NOT_FOR_SPORT.includes(categories[0])) return "padel";
  const category = categories.at(-1);
  if (category === "gym") {
    // The lists that brands give of their own places.
    const isGym = source === "AllThePlaces" || (GYM.test(text) && !NOT_GYM.test(text));
    return isGym ? "gym" : null;
  }
  return category === "swimming_pool" && POOL.test(text) && !NOT_POOL.test(text) ? "pool" : null;
}

// "Le Lac" and "Restaurant Le Lac", as given by `plain`.
function haveSameName(name, other) {
  const [short, long] = [name, other].sort((a, b) => a.length - b.length);
  return short.length > 2 && ` ${long} `.includes(` ${short} `);
}

const SAME_PLACE_METERS = 200;
const SAME_NAME_METERS = 1000;

function isSame([lat1, lon1, name1], [lat2, lon2, name2]) {
  const meters = turf.distance([lon1, lat1], [lon2, lat2], { units: "meters" });
  if (meters <= SAME_PLACE_METERS) return true;
  if (meters > SAME_NAME_METERS) return false;
  const [short, long] = [plain(name1), plain(name2)].sort((a, b) => a.length - b.length);
  return short !== "" && long.includes(short);
}

// As in OpenStreetMap. Gyms are not among the sports there.
const SPORTS = { padel: "padel", pool: "swimming" };

const round = (n) => Math.round(n * 1e5) / 1e5;

// The files of build-places.mjs, with the places they do not have yet.
export function addPlaces(files, places) {
  const added = { ...files };
  for (const place of places.toSorted((a, b) => b.confidence - a.confidence)) {
    const type = typeOf(place);
    if (!type) continue;
    const row = [round(place.lat), round(place.lon), place.name];
    if (added[type].some((known) => isSame(row, known))) continue;
    added[type] = [...added[type], row];
    if (SPORTS[type]) added.sport = [...added.sport, [...row, SPORTS[type]]];
  }
  return added;
}

// What Overture calls the places of each type. Filed under something else, the same name
// can be a bar next to a park, or the car park below.
const SHOPS = ["shopping", "food_and_drink"];
const SPORTS_PLACES = ["sports_and_recreation"];
const CATEGORIES = {
  childcare: ["services_and_business"],
  playground: ["sports_and_recreation", "community_and_government"],
  parks: ["sports_and_recreation", "community_and_government"],
  market: ["shopping"],
  grocery: SHOPS,
  supermarket: SHOPS,
  bakery: SHOPS,
  food_shop: SHOPS,
  padel: SPORTS_PLACES,
  gym: SPORTS_PLACES,
  pool: SPORTS_PLACES,
  sport: SPORTS_PLACES,
  health: ["shopping", "health_care"],
  catering: ["food_and_drink"],
  culture: ["arts_and_entertainment", "cultural_and_historic"],
};
// Car parks, stations.
const NEVER = "travel_and_transportation";

// Two sources never put a place exactly at the same point.
const SAME_CONTACT_METERS = 50;
// At least 70 m wide: a place nearer than the above is in the same square, or in one around.
const SQUARES_PER_DEGREE = 1000;

// The files of build-places.mjs, with the contacts that their details do not have, from
// the nearest place with the same name.
export function addContacts(files, contacts) {
  const square = (degrees) => Math.floor(degrees * SQUARES_PER_DEGREE);
  const squares = Map.groupBy(
    contacts.map((contact) => ({ ...contact, words: plain(contact.name) })),
    ({ lat, lon }) => `${square(lat)},${square(lon)}`
  );
  const around = [-1, 0, 1];

  function contactOf([lat, lon, name], type) {
    const words = plain(name);
    const isSamePlace = ({ words: other, categories: [category] }) =>
      CATEGORIES[type].includes(category)
        ? haveSameName(words, other)
        : category !== NEVER && words !== "" && words === other;
    const near = around.flatMap((i) =>
      around.flatMap((j) => squares.get(`${square(lat) + i},${square(lon) + j}`) ?? [])
    );
    return near
      .filter(isSamePlace)
      .map((contact) => {
        const meters = turf.distance([lon, lat], [contact.lon, contact.lat], { units: "meters" });
        return { ...contact, meters };
      })
      .filter(({ meters }) => meters <= SAME_CONTACT_METERS)
      .sort((a, b) => a.meters - b.meters)[0];
  }

  const added = { ...files };
  for (const type of Object.keys(CATEGORIES)) {
    const name = detailsFile(type);
    if (!files[name]) continue;
    const rows = Object.values(Object.groupBy(files[type], positionOf));
    // Not when two are at the same point, as for their other details.
    const found = rows.flatMap(([row, other]) => {
      const contact = !other && row[2] && contactOf(row, type);
      if (!contact) return [];
      const { phone, web, address } = contact;
      const position = positionOf(row);
      return [[position, { ...clean({ phone, web, address }), ...files[name][position] }]];
    });
    added[name] = { ...files[name], ...Object.fromEntries(found) };
  }
  return added;
}

async function fetchText(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return response.text();
}

// Each month has its folder, and the last two are kept.
async function latestFiles() {
  const folders = await fetchText(`${BUCKET}/?list-type=2&prefix=release/&delimiter=/`);
  const release = [...folders.matchAll(/<Prefix>release\/(\d{4}-\d\d-\d\d\.\d+)\/</g)]
    .map(([, name]) => name)
    .sort()
    .at(-1);
  const prefix = `release/${release}/theme=places/type=place/`;
  const list = await fetchText(`${BUCKET}/?list-type=2&prefix=${prefix}`);
  const files = [...list.matchAll(/<Key>([^<]+\.parquet)<\/Key>/g)].map(([, key]) => `${BUCKET}/${key}`);
  if (!files.length) throw new Error("Overture: no file of places");
  return files;
}

// The parts of a file whose places can be in the box. They are sorted by position: a few
// for one region.
export function rowsWithin({ row_groups }, [minLon, minLat, maxLon, maxLat]) {
  let end = 0;
  return row_groups.flatMap(({ columns, num_rows }) => {
    const rowStart = end;
    end += Number(num_rows);
    const range = (name) =>
      columns.find(({ meta_data }) => meta_data.path_in_schema.join(".") === `bbox.${name}`).meta_data
        .statistics;
    const isNear =
      range("xmin").min_value <= maxLon &&
      range("xmax").max_value >= minLon &&
      range("ymin").min_value <= maxLat &&
      range("ymax").max_value >= minLat;
    return isNear ? [{ rowStart, rowEnd: end }] : [];
  });
}

// Six at a time.
async function inTurn(jobs) {
  const results = [];
  const queue = jobs.entries();
  const work = async () => {
    for (const [i, job] of queue) results[i] = await job();
  };
  await Promise.all(Array.from({ length: 6 }, work));
  return results.flat();
}

// "12 Rue du Lac, 92999 Ville" as "12 Rue du Lac". Longer ones are directions.
const streetOf = (address) => address?.freeform?.match(/^\d[^,]{3,50}(?=,|$)/)?.[0].trim();

// `places` are those that typeOf knows, inside `area`, a closed ring of [lon, lat].
// `contacts` are those of every type that can be reached.
export async function overturePlaces(area) {
  const region = turf.polygon([area]);
  const box = turf.bbox(region);
  const parts = await inTurn(
    (await latestFiles()).map((url) => async () => {
      const file = await asyncBufferFromUrl({ url });
      const metadata = await parquetMetadataAsync(file);
      return rowsWithin(metadata, box).map((rows) => ({ file, metadata, ...rows }));
    })
  );
  const found = await inTurn(
    parts.map((part) => async () => {
      const columns = [
        ...["names", "taxonomy", "confidence", "operating_status", "sources", "bbox"],
        ...["phones", "websites", "addresses"],
      ];
      const rows = await parquetReadObjects({ ...part, columns, compressors });
      return rows
        .map(({ names, taxonomy, confidence, operating_status, sources, bbox, ...contact }) => ({
          name: names?.primary ?? null,
          categories: taxonomy?.hierarchy ?? [],
          confidence,
          status: operating_status ?? null,
          // The one that describes the place: others only confirm that it is open.
          source: sources?.find(({ property }) => !property)?.dataset,
          lat: (bbox.ymin + bbox.ymax) / 2,
          lon: (bbox.xmin + bbox.xmax) / 2,
          phone: phoneOf(contact.phones?.[0]),
          web: webOf(contact.websites?.[0]),
          address: streetOf(contact.addresses?.[0]),
        }))
        .filter(isReliable);
    })
  );
  const places = found.filter(
    (place) => typeOf(place) && turf.booleanPointInPolygon([place.lon, place.lat], region)
  );
  // As when Overture changes the way it files them.
  const missing = ["padel", "gym", "pool"].filter((type) => !places.some((p) => typeOf(p) === type));
  if (missing.length) throw new Error(`Overture: nothing found for ${missing}`);
  return { places, contacts: found.filter(({ name, phone, web }) => name && (phone || web)) };
}
