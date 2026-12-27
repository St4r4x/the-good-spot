import type { LucideIcon } from "lucide-react";
import { homeTitle } from "./address";
import type { Poi, PoiGroup } from "./api";
import { getJson } from "./get-json";
import { MAX_PLACE_NAME_LENGTH } from "./my-places";
import { nearestAddress } from "./nearest-address";
import { placeDetails } from "./place-details";
import {
  areIn,
  FOUND_ICONS,
  isAddress,
  isInRegion,
  PARIS,
  plain,
  searchPlaces,
  STATION,
  wordsOf,
  type Found,
} from "./place-search";
import { fromFiles } from "./places";
import { metersBetween, POI_GROUP_ICONS, POI_GROUP_LABELS, sportLabels } from "./pois";
import { MIN_LETTERS, type Suggestion } from "./suggestions";
import { townName } from "./town";
import { fetchTransit, type Transit } from "./transit";

type Point = { lat: number; lon: number };

// Where people go often. The others are found by their address.
const GROUPS: PoiGroup[] = [
  "padel",
  "gym",
  "pool",
  "sport",
  "childcare",
  "school",
  "parks",
  "culture",
  "health",
  "market",
  "supermarket",
];
const MOST = 6;
const MOST_KNOWN = 5;
// From the centre of a town. The whole of Paris is larger.
const TOWN_METERS = 4000;
const PARIS_METERS = 7000;
// The courts of a club, or the same place in two lists.
const SAME_PLACE_METERS = 150;
// Two lists can put the same name at each end of a place.
const SAME_NAME_METERS = 1000;
// "Terrain n°3" of an unknown club.
const COURT_NUMBER = /^(terrain|court|piste|gymnase)\b.* (n?\d+|[a-z])$/;

type Known = {
  poi: Poi & { name: string };
  label: string;
  words: string[];
  // Its name without spaces, from each of its words.
  ends: string[];
};

const compactOf = (name: string) => plain(name).replaceAll(" ", "");
const between = (a: Point, b: Point) => metersBetween([a.lon, a.lat], [b.lon, b.lat]);

function labelOf(poi: Poi): string {
  const group = POI_GROUP_LABELS[poi.group];
  if (poi.group !== "sport") return group;
  const known = sportLabels(poi).filter((label) => !label.startsWith("Autres"));
  return known.join(", ") || group;
}

const read = new Map<PoiGroup, Promise<Known[]>>();

function placesOf(group: PoiGroup): Promise<Known[]> {
  const known = read.get(group);
  if (known) return known;
  const reading = fromFiles([group]).then((pois) =>
    pois.flatMap((poi) => {
      const { name } = poi;
      if (!name || COURT_NUMBER.test(plain(name))) return [];
      const label = labelOf(poi);
      const words = plain(name).split(" ");
      const ends = words.map((_, i) => words.slice(i).join(""));
      return [{ poi: { ...poi, name }, label, words: [...words, ...plain(label).split(" ")], ends }];
    })
  );
  read.set(group, reading);
  // To try again later.
  reading.catch(() => read.delete(group));
  return reading;
}

// Those that could be loaded.
const knownPlaces = async (): Promise<Known[]> =>
  (await Promise.all(GROUPS.map((group) => placesOf(group).catch(() => [])))).flat();

// "4 padel" is "4PADEL", and "basicfit" is "Basic-Fit".
function isNamed({ words, ends }: Known, typed: string[]): boolean {
  if (!typed.length) return false;
  if (typed.every((word) => words.some((known) => known.startsWith(word)))) return true;
  const together = typed.join("");
  return together.length > MIN_LETTERS && ends.some((end) => end.startsWith(together));
}

const nearestFirst = (places: Known[], point: Point) =>
  places
    .map((place) => ({ place, meters: between(place.poi, point) }))
    .sort((a, b) => a.meters - b.meters);

// Only when the town starts with what was typed: "georges" is not for Villeneuve-Saint-Georges.
async function townNamed(typed: string): Promise<{ centre: Point; meters: number } | null> {
  const name = typed.replace(/\bst(e?)\b/g, "saint$1");
  if (name.length < MIN_LETTERS) return null;
  const { features } = await getJson("https://data.geopf.fr/geocodage/search", {
    q: name,
    index: "address",
    type: "municipality",
    autocomplete: "1",
    limit: "1",
    lat: String(PARIS.lat),
    lon: String(PARIS.lon),
  });
  if (!features.length) return null;
  const [{ geometry, properties }] = features;
  const known = wordsOf(plain(townName(properties.city))).join(" ");
  if (!known.startsWith(wordsOf(name).join(" "))) return null;
  const [lon, lat] = geometry.coordinates;
  return { centre: { lat, lon }, meters: properties.citycode === "75056" ? PARIS_METERS : TOWN_METERS };
}

// "tennis montrouge": the last words can be a town.
async function findInTown(typed: string[], places: Known[]): Promise<Known[]> {
  const ways = typed.flatMap((first, i) => {
    // "piscine de…" is only the end of what comes before.
    if (i === 0 || !wordsOf(first).length) return [];
    const head = wordsOf(typed.slice(0, i).join(" "));
    const named = places.filter((place) => isNamed(place, head));
    return named.length ? [{ named, town: townNamed(typed.slice(i).join(" ")).catch(() => null) }] : [];
  });
  // The longest name of a town first.
  for (const { named, town } of ways) {
    const found = await town;
    if (!found) continue;
    return nearestFirst(named, found.centre)
      .filter(({ meters }) => meters < found.meters)
      .map(({ place }) => place);
  }
  return [];
}

type Named = Point & { name: string };

function isSame(a: Named, b: Named): boolean {
  const [one, other] = [compactOf(a.name), compactOf(b.name)];
  return between(a, b) < SAME_PLACE_METERS && (one.includes(other) || other.includes(one));
}

async function findKnown(query: string, near: Point): Promise<Known[]> {
  const places = await knownPlaces();
  const typed = plain(query).split(" ");
  const named = places.filter((place) => isNamed(place, wordsOf(typed.join(" "))));
  const all = [...nearestFirst(named, near).map(({ place }) => place), ...(await findInTown(typed, places))];
  const kept: Known[] = [];
  for (const place of all) {
    if (kept.length === MOST_KNOWN) break;
    if (!kept.some(({ poi }) => isSame(poi, place.poi))) kept.push(place);
  }
  return kept;
}

const addresses = new Map<string, Promise<string | null>>();

// The nearest one, which also gives the town. Null when there is none.
function addressAt({ lat, lon }: Point): Promise<string | null> {
  const key = `${lat},${lon}`;
  const known = addresses.get(key);
  if (known) return known;
  const asking = nearestAddress(lat, lon).then((found) => found && found.address.replace(/, France$/, ""));
  addresses.set(key, asking);
  asking.catch(() => addresses.delete(key));
  return asking.catch(() => null);
}

type NamedPlace = Named & { kind: string | null; street: string | undefined; Icon: LucideIcon };

async function suggestPlace({ name, lat, lon, kind, street, Icon }: NamedPlace): Promise<Suggestion> {
  const nearest = await addressAt({ lat, lon });
  const text = nearest && street ? nearest.replace(/^.*(?=, \d{5} )/, street) : nearest;
  return {
    name,
    detail: [kind, text && homeTitle(text)].filter(Boolean).join(" · "),
    text: text ?? name,
    lat,
    lon,
    label: name.slice(0, MAX_PLACE_NAME_LENGTH).trim(),
    Icon,
  };
}

async function suggestKnown({ poi, label }: Known): Promise<Suggestion> {
  const { address } = await placeDetails(poi);
  return suggestPlace({ ...poi, kind: label, street: address, Icon: POI_GROUP_ICONS[poi.group] });
}

function suggestFound(found: Found): Suggestion | Promise<Suggestion> {
  const { kind, name, detail } = found;
  const Icon = FOUND_ICONS[kind];
  if (kind === "town") {
    const { lat, lon } = found.town;
    return { name, detail, text: name, lat, lon, Icon };
  }
  if (kind === "exact" || kind === "street") {
    const { lat, lon } = kind === "exact" ? found.place : found;
    // Without what is said of a number that is not known.
    const text = `${name}, ${detail.split(",")[0]}`;
    return { name, detail, text, lat, lon, Icon };
  }
  const { lat, lon } = found;
  const place = suggestPlace({ name, lat, lon, kind: null, street: undefined, Icon });
  // Its lines say more than its address.
  return kind === "station" ? place.then((station) => ({ ...station, detail })) : place;
}

let transit: Promise<Transit | null> | null = null;

function loadTransit(): Promise<Transit | null> {
  return (transit ??= fetchTransit().catch(() => {
    // To try again later.
    transit = null;
    return null;
  }));
}

function isUseful(found: Found, text: string, known: Known[]): boolean {
  const { kind, name, detail } = found;
  // A town is not an answer about what else was typed.
  if (kind === "town") return !known.length && areIn(wordsOf(text), name);
  if (!known.length) return true;
  if (!isInRegion(found)) return false;
  if (kind === "exact" || kind === "street") {
    // The others only look like the name of a place.
    return areIn(wordsOf(text), name, detail) && (isAddress(text) || isAddress(plain(name)));
  }
  // The pharmacy next to it, which has its name, is another place.
  if (kind === "station") return true;
  return !known.some(({ poi }) => {
    const isSameName = compactOf(poi.name) === compactOf(name);
    return isSame(poi, found) || (isSameName && between(poi, found) < SAME_NAME_METERS);
  });
}

// What a place they go to can be: a name, a kind of place with or without a town, or an address.
// The nearest to `near` first. Fails when nothing answers.
export async function searchMyPlaces(query: string, near: Point | null): Promise<Suggestion[]> {
  const text = plain(query);
  if (text.length < MIN_LETTERS) {
    // They will be there once something is typed.
    void knownPlaces();
    void loadTransit();
    return [];
  }
  const [known, listed] = await Promise.all([
    findKnown(query, near ?? PARIS),
    loadTransit()
      .then((lines) => searchPlaces(query, null, lines))
      .catch((error: unknown) => ({ error })),
  ]);
  if ("error" in listed && !known.length) throw listed.error;
  const others = ("error" in listed ? [] : listed).filter((found) => isUseful(found, text, known));
  // Each one can ask for its address: only those that are shown.
  const first = known.map((place) => () => suggestKnown(place));
  const second = others.map((found) => () => suggestFound(found));
  // Where it is, rather than its name. "4 padel" is a name.
  const isWhere =
    (isAddress(text) || STATION.test(text)) &&
    !known.some(({ ends }) => ends[0].startsWith(compactOf(query)));
  const shown = (isWhere ? [...second, ...first] : [...first, ...second]).slice(0, MOST);
  return Promise.all(shown.map((suggest) => suggest()));
}
