import {
  Building2,
  GraduationCap,
  House,
  MapPin,
  Signpost,
  TrainFront,
  type LucideIcon,
} from "lucide-react";
import { isPointInPolygon } from "./geo";
import { getJson } from "./get-json";
import type { HomePlace } from "./home-place";
import { metersBetween } from "./pois";
import { MIN_LETTERS } from "./suggestions";
import { findTown, townName, type Town, type TownArea } from "./town";
import { linesByMode, type Station, type Transit } from "./transit";

// What can be found by its name to say where a housing is.
export type Spot = {
  name: string;
  detail: string;
  kind: "street" | "station" | "school" | "place";
  lat: number;
  lon: number;
  // How far from there the housing can be.
  meters: number;
  // As in "vers Barbara (métro)". Null when the address found there says enough.
  from: string | null;
};
export type Found = Spot | { kind: "exact"; name: string; detail: string; place: HomePlace } | TownFound;
type TownFound = { kind: "town"; name: string; detail: string; town: Town };

// The national lists of addresses and of places. See lib/suggestions.ts.
const GEOCODER = "https://data.geopf.fr/geocodage/search";
export const PARIS = { lat: 48.8566, lon: 2.3522 };
const MOST = 8;
// About as far as Île-de-France goes: many streets have the same name.
const REGION_METERS = 90_000;
// Listings give the station of the next town when it is the nearest.
const STATION_METERS = 600;

const ACCURACY = { street: 200, station: 300, school: 100, place: 200, district: 500 };

export const plain = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const NUMBER = /^\d{1,4}(?: ?(?:bis|ter|quater|[a-d]))? (?=[a-z])/;
const STREET =
  /^(rue|avenue|av|ave|boulevard|bd|bld|bvd|allee|impasse|villa|chemin|passage|quai|place|pl|cours|sentier|route)\b/;
export const STATION = /^(metro|rer|tram|tramway|train|gare|station|arret)\b ?/;
const LITTLE = new Set(["a", "au", "aux", "d", "de", "des", "du", "en", "et", "l", "la", "le", "les", "sur"]);

// Of a text without accents.
export const wordsOf = (text: string) => text.split(" ").filter((word) => word && !LITTLE.has(word));

// "5 rue…", "place…"
export const isAddress = (text: string) => NUMBER.test(text) || STREET.test(text);

// Whether each word that was typed starts one of these.
export function areIn(words: string[], ...names: string[]): boolean {
  const known = names.flatMap((name) => plain(name).split(" "));
  return words.every((word) => known.some((name) => name.startsWith(word)));
}

type Geometry = { coordinates: [number, number] };
type AddressFeature = {
  geometry: Geometry;
  properties: { type: string; name: string; postcode: string; city: string; citycode: string; score: number };
};
type PoiFeature = {
  geometry: Geometry;
  properties: { toponym: string; category: string[]; city?: string[]; citycode?: string[]; score: number };
};
// `isNamed` is false when it only looks like what was typed.
type Scored = { found: Found; score: number; isNamed: boolean };

// With the centre of the town too: some schools are not found with its code alone.
const within = (town: Town | null) => ({
  ...(town && { citycode: town.code }),
  lat: String((town ?? PARIS).lat),
  lon: String((town ?? PARIS).lon),
  autocomplete: "1",
});

async function findAddresses(query: string, town: Town | null): Promise<Scored[]> {
  const { features } = await getJson(GEOCODER, { q: query, index: "address", limit: "6", ...within(town) });
  const [number] = plain(query).match(NUMBER) ?? [];
  const words = wordsOf(plain(query).replace(NUMBER, "").replace(STREET, ""));
  return (features as AddressFeature[]).flatMap(({ geometry, properties }): Scored[] => {
    const { type, name, postcode, city, citycode, score } = properties;
    const [lon, lat] = geometry.coordinates;
    const isNamed = areIn(words, name);
    // It always gives something.
    if (score < 0.5 && !isNamed) return [];
    if (type === "municipality") {
      if (citycode === town?.code) return [];
      const other = { code: citycode, name: townName(city), lat, lon };
      return [{ score, isNamed, found: { kind: "town", name: other.name, detail: `Ville, ${postcode}`, town: other } }];
    }
    const where = `${postcode} ${city}`;
    if (type !== "housenumber") {
      const detail = number ? `${where}, sans ce numéro` : where;
      return [{ score, isNamed, found: { kind: "street", name, detail, lat, lon, meters: ACCURACY.street, from: null } }];
    }
    const place = { address: `${name}, ${where}, France`, lat, lon, townCode: citycode, meters: null };
    return [{ score, isNamed, found: { kind: "exact", name, detail: where, place } }];
  });
}

const SCHOOL = /^(enseignement primaire|collège|lycée)$/;
// Nobody says where they live from these. The stations are known better from the lines.
const USELESS =
  /^(administratif|parking|service dédié|réservoir|pont|dalle|borne|gare|station|arrêt|petit terrain|piste|terrain)/;
const DISTRICT = /^(quartier|lieu-dit)/;

async function findPois(query: string, words: string[], town: Town | null): Promise<Scored[]> {
  const { features } = await getJson(GEOCODER, { q: query, index: "poi", limit: "15", ...within(town) });
  return (features as PoiFeature[]).flatMap(({ geometry, properties }): Scored[] => {
    const { toponym, category, city, score } = properties;
    const [name, type] = [String(toponym), category[0] ?? ""];
    if (!city?.[0] || USELESS.test(type) || !areIn(words, name, type)) return [];
    const [lon, lat] = geometry.coordinates;
    const isSchool = SCHOOL.test(type);
    const accuracy = isSchool ? "school" : DISTRICT.test(type) ? "district" : "place";
    const spot = { name, detail: townName(city[0]), lat, lon, meters: ACCURACY[accuracy], from: name };
    return [{ score, isNamed: true, found: { kind: isSchool ? "school" : "place", ...spot } }];
  });
}

function stationSpot(station: Station, { lines }: Transit): Spot {
  const { name, lat, lon } = station;
  const modes = linesByMode(station, lines);
  const [{ label }] = modes;
  return {
    name,
    detail: modes.map((mode) => `${mode.label} ${mode.lines.map((line) => line.name).join(", ")}`).join(" · "),
    kind: "station",
    lat,
    lon,
    meters: ACCURACY.station,
    from: `${name} (${label === "RER" ? label : label.toLowerCase()})`,
  };
}

function isNearTown({ lat, lon }: Station, { town, outline }: TownArea): boolean {
  if (!outline) return metersBetween([lon, lat], [town.lon, town.lat]) < 2000;
  // Four points around are enough to know that it is just outside.
  const north = STATION_METERS / 111_000;
  const east = north / Math.cos((lat * Math.PI) / 180);
  const around: [number, number][] = [[0, 0], [north, 0], [-north, 0], [0, east], [0, -east]];
  return around.some(([y, x]) => isPointInPolygon([lon + x, lat + y], outline));
}

// The nearest to its centre first.
export function stationsOf(area: TownArea, transit: Transit): Spot[] {
  const { town } = area;
  const fromCentre = ({ lat, lon }: Station) => metersBetween([lon, lat], [town.lon, town.lat]);
  return transit.stations
    .filter((station) => isNearTown(station, area))
    .sort((a, b) => fromCentre(a) - fromCentre(b))
    .map((station) => stationSpot(station, transit));
}

export const FOUND_ICONS: Record<Found["kind"], LucideIcon> = {
  exact: House,
  street: Signpost,
  station: TrainFront,
  school: GraduationCap,
  place: MapPin,
  town: Building2,
};

export const wholeTown = (town: Town): TownFound => ({
  kind: "town",
  name: town.name,
  detail: "Toute la ville",
  town,
});

// The town itself once its name is being typed, and another one once its name is complete.
async function townsNamed(query: string, { town }: TownArea): Promise<Found[]> {
  const text = plain(query);
  if (plain(town.name).startsWith(text)) return [wholeTown(town)];
  if (isAddress(text) || STATION.test(text)) return [];
  const other = await findTown(query, null);
  if (!other || other.code === town.code || plain(other.name) !== text) return [];
  return [{ ...wholeTown(other), detail: "Autre ville" }];
}

export function isInRegion(found: Found): boolean {
  const { lat, lon } = found.kind === "exact" ? found.place : found.kind === "town" ? found.town : found;
  return metersBetween([lon, lat], [PARIS.lon, PARIS.lat]) < REGION_METERS;
}

async function searchIn(query: string, area: TownArea | null, transit: Transit | null): Promise<Found[]> {
  const text = plain(query);
  const town = area?.town ?? null;
  const isStreet = isAddress(text);
  const isStation = STATION.test(text);
  const words = wordsOf(text.replace(STATION, ""));
  const known = transit
    ? area
      ? stationsOf(area, transit)
      : transit.stations.map((station) => stationSpot(station, transit))
    : [];
  const stations = isStreet
    ? []
    : known.filter(({ name, detail }) => areIn(words, name, detail));
  if (isStation) return stations.slice(0, MOST);
  const answers = await Promise.all([
    findAddresses(query, town),
    isStreet ? [] : findPois(query, wordsOf(text), town),
  ]);
  const all = answers.flat().sort((a, b) => b.score - a.score);
  const near = all.filter(({ found }) => isInRegion(found));
  const scored = near.length ? near : all;
  const named = scored.filter(({ isNamed }) => isNamed);
  const others = (named.length || stations.length ? named : scored).map(({ found }) => found);
  const isAsked = ({ kind, name }: Found) => kind === "town" && plain(name) === text;
  const seen = new Set<string>();
  return [...others.filter(isAsked), ...stations.slice(0, 3), ...others]
    .filter(({ name, detail }) => {
      const key = plain(`${name} ${detail}`);
      return !seen.has(key) && seen.add(key);
    })
    .slice(0, MOST);
}

// In the town first, and anywhere when nothing has that name there.
export async function searchPlaces(
  query: string,
  area: TownArea | null,
  transit: Transit | null
): Promise<Found[]> {
  const text = plain(query);
  if (text.length < MIN_LETTERS) return [];
  if (!area) return searchIn(query.trim(), null, transit);
  const [towns, found] = await Promise.all([
    townsNamed(query.trim(), area),
    searchIn(query.trim(), area, transit),
  ]);
  if (found.length || towns.length) return [...towns, ...found].slice(0, MOST);
  return searchIn(query.trim(), null, transit);
}
