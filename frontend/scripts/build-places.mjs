// Builds public/places/: the places of Île-de-France, one file for each type. The site
// does it when it is published (.github/workflows/web.yml). By hand, with osmium-tool
// installed:
//   node scripts/build-places.mjs
//
// Sources: OpenStreetMap contributors, ODbL, from the extracts of Geofabrik, and Overture
// Maps for what they do not have (see overture.mjs). For schools, the Ministry of Education
// and some towns (see schools.mjs). For what flats are sold for, the DGFiP (see prices.mjs).
// For the aids to buy one, the Ministry of Housing and the region (see zones.mjs).
import { execFileSync, spawn } from "node:child_process";
import { createWriteStream } from "node:fs";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";
import * as turf from "@turf/turf";
import { GROUPS, groupsOfTags, OLD_GROUPS } from "../../supabase/functions/api/groups.ts";
import { detailsFile, detailsOf, positionOf } from "./details.mjs";
import { addContacts, addPlaces, overturePlaces } from "./overture.mjs";
import { PRICE_FILES, priceFiles, spellTowns } from "./prices.mjs";
import { addSchools, SCHOOL_FILES, schoolFiles } from "./schools.mjs";
import { download } from "./source.mjs";
import { ZONE_FILES, zoneFiles } from "./zones.mjs";

const SOURCE = process.env.PLACES_SOURCE ?? "https://download.geofabrik.de/europe/france";
const OUTPUT = fileURLToPath(new URL("../public/places/", import.meta.url));

const TYPES = Object.keys(GROUPS).filter((group) => !OLD_GROUPS.includes(group));
// Schools have their own sheets, and there is nothing to say of a bus stop.
const DETAILS_FILES = TYPES.filter((type) => !["school", "public_transport"].includes(type)).map(detailsFile);

// Around 1 m.
const round = (n) => Math.round(n * 1e5) / 1e5;

// The middle of the rectangle around a shape, as [lat, lon].
function centreOf({ coordinates }) {
  const numbers = coordinates.flat(Infinity);
  const [min, max] = [[Infinity, Infinity], [-Infinity, -Infinity]];
  numbers.forEach((n, i) => {
    min[i % 2] = Math.min(min[i % 2], n);
    max[i % 2] = Math.max(max[i % 2], n);
  });
  return [round((min[1] + max[1]) / 2), round((min[0] + max[0]) / 2)];
}

// Osmium writes a closed way twice: as a line, then as an area with twice its number. The
// areas of relations have odd numbers.
function objectOf(id) {
  const number = Number(id.slice(1));
  return id[0] === "a" && number % 2 === 0 ? `w${number / 2}` : id;
}

const isClub = ({ name, leisure, club }) =>
  name && (["sports_centre", "stadium", "sports_hall", "park"].includes(leisure) || club);

// Two in three padel courts have no name, but most are drawn inside a club, a stadium or a
// park that has one: they take the name and the details of the smallest.
function nameCourts(places, details, clubs) {
  const around = clubs
    .map((club) => ({ ...club, size: turf.area(club.geometry), bbox: turf.bbox(club.geometry) }))
    .sort((a, b) => a.size - b.size);
  const rows = Map.groupBy([...places.padel, ...places.sport], positionOf);
  for (const [lat, lon, name] of places.padel) {
    if (name) continue;
    const club = around.find(
      ({ geometry, bbox }) =>
        turf.booleanPointInPolygon([lon, lat], turf.bboxPolygon(bbox)) &&
        turf.booleanPointInPolygon([lon, lat], geometry)
    );
    if (!club) continue;
    const position = positionOf([lat, lon]);
    // Also among the other sports, as the same place.
    for (const row of rows.get(position)) row[2] ??= club.tags.name;
    for (const type of ["padel", "sport"]) {
      const known = details[detailsFile(type)];
      if (position in known) known[position] = { ...detailsOf(club.tags), ...known[position] };
    }
  }
}

const emptyDetails = () => Object.fromEntries(DETAILS_FILES.map((name) => [name, {}]));

// `lines` holds one GeoJSON feature each. Gives [lat, lon, name] by type, then the
// sport, or the codes of a school. The files of details are also there.
export async function placesOf(lines) {
  const places = Object.fromEntries(TYPES.map((type) => [type, []]));
  const details = emptyDetails();
  const seen = new Set();
  const clubs = [];
  for await (const line of lines) {
    const { id, geometry, properties: tags } = JSON.parse(line);
    if (isClub(tags) && geometry.type?.endsWith("Polygon")) clubs.push({ geometry, tags });
    const groups = groupsOfTags(tags, TYPES);
    if (!groups.length || seen.has(objectOf(id))) continue;
    seen.add(objectOf(id));
    const place = [...centreOf(geometry), tags.name ?? null];
    const more = { sport: tags.sport, school: tags["ref:UAI"] };
    for (const group of groups) {
      places[group].push(more[group] ? [...place, more[group]] : place);
      const known = details[detailsFile(group)];
      if (!known) continue;
      const position = positionOf(place);
      // Two at the same point: there is no telling which one is asked for.
      known[position] = position in known ? {} : detailsOf(tags);
    }
  }
  nameCourts(places, details, clubs);
  for (const known of Object.values(details)) {
    for (const [position, found] of Object.entries(known)) {
      if (!Object.keys(found).length) delete known[position];
    }
  }
  return { ...places, ...details };
}

// The outline used to cut the extract, as a closed ring of [lon, lat].
export function areaOf(poly) {
  const [, first, ...others] = poly.split(/^END$/m)[0].split("\n").map((line) => line.trim());
  if (!first || poly.match(/^END$/gm)?.length !== 2) throw new Error("Outline in several pieces");
  const ring = others.filter(Boolean).map((line) => line.split(/\s+/).map((n) => round(Number(n))));
  return [...ring, ring[0]];
}

const osmium = (...args) => execFileSync("osmium", args, { encoding: "utf8" }).trim();

// The content of each file, from the extract.
async function build(folder) {
  const [extract, filtered] = [join(folder, "all.osm.pbf"), join(folder, "places.osm.pbf")];
  const area = areaOf(await (await download(`${SOURCE}/ile-de-france.poly`)).text());
  const { body } = await download(`${SOURCE}/ile-de-france-latest.osm.pbf`);
  await pipeline(Readable.fromWeb(body), createWriteStream(extract));

  const tags = TYPES.flatMap((type) => GROUPS[type].tags);
  const filters = tags.map(([key, value]) => `nwr/${key}${value ? `=${value}` : ""}`);
  osmium("tags-filter", "--no-progress", "-o", filtered, extract, ...new Set(filters));
  const exported = spawn(
    "osmium",
    ["export", filtered, "-f", "geojsonseq", "-x", "print_record_separator=false", "-u", "type_id"],
    { stdio: ["ignore", "pipe", "inherit"] }
  );
  const ended = new Promise((resolve, reject) => {
    exported.on("error", reject);
    exported.on("close", (code) => (code ? reject(new Error(`osmium: ${code}`)) : resolve()));
  });
  const [places] = await Promise.all([placesOf(createInterface({ input: exported.stdout })), ended]);

  const empty = TYPES.filter((type) => !places[type].length);
  if (empty.length) throw new Error(`Nothing found for ${empty}`);
  const date = osmium("fileinfo", "-g", "header.option.osmosis_replication_timestamp", extract);
  return { index: { date: date.slice(0, 10), area }, ...places };
}

// Shown by GitHub on the page of the task.
function warn(message, error) {
  // `fetch` only gives its reason as the cause.
  const reason = [error.message, error.cause?.code, error.cause?.message].filter(Boolean).join(", ");
  console.log(`::warning::${message}: ${reason}`);
}

// Always has its time, even when the sources have used all of theirs.
async function published(name) {
  const url = `${process.env.NEXT_PUBLIC_SITE_URL}/places/${name}.json`;
  const response = await fetch(url, { signal: AbortSignal.timeout(60_000) });
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return response.json();
}

const allPublished = async (names) =>
  Object.fromEntries(await Promise.all(names.map(async (name) => [name, await published(name)])));

// The files that are already published, when a source does not answer.
async function online(error) {
  warn("Places not updated, the published ones are kept", error);
  const places = await allPublished(["index", ...TYPES]);
  const details = await allPublished(DETAILS_FILES).catch((reason) => {
    warn("No details about places", reason);
    return emptyDetails();
  });
  return { ...places, ...details };
}

const keepPublished = (what, names) => (error) => {
  warn(`${what} not updated, the published ones are kept`, error);
  return allPublished(names).catch((reason) => {
    warn(`${what} left out`, reason);
    return {};
  });
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const folder = await mkdtemp(join(tmpdir(), "places-"));
  let files = await build(folder).catch(online);
  await rm(folder, { recursive: true });
  // Those already published may have some of them: they are not added twice.
  files = await overturePlaces(files.index.area).then(
    ({ places, contacts }) => addContacts(addPlaces(files, places), contacts),
    online
  );
  const [schools, prices, zones] = await Promise.all([
    schoolFiles(published, warn).catch(keepPublished("Schools", SCHOOL_FILES)),
    priceFiles(published).catch(keepPublished("Prices", PRICE_FILES)),
    zoneFiles().catch(keepPublished("Zones", ZONE_FILES)),
  ]);
  files = { ...addSchools(files, schools), ...spellTowns(prices, schools), ...zones };
  await mkdir(OUTPUT, { recursive: true });
  for (const [name, content] of Object.entries(files)) {
    const text = JSON.stringify(content);
    await writeFile(join(OUTPUT, `${name}.json`), text);
    const count = content.date ?? content.until ?? Object.keys(content.squares ?? content).length;
    console.log(`${name}: ${count}, ${text.length} characters`);
  }
}
