// The same place often comes from both Geoapify and OpenStreetMap.
export type PoiGroup =
  | "education"
  | "sport"
  | "commerce"
  | "health"
  | "parks"
  | "catering"
  | "public_transport"
  | "culture";

export type Place = {
  lat: number;
  lon: number;
  name: string | null;
  group: PoiGroup;
  source: "geoapify" | "overpass";
  osm_id: number | null;
  osm_type: string | null;
  sport: string | null;
};

const MAX_METRES = 30;
const MIN_SIMILARITY = 0.8;
// Wider than MAX_METRES both ways up to 70 degrees of latitude, so duplicates are always
// in the same cell or in one that touches it.
const CELL = 0.001;

const normalize = (name: string | null) =>
  (name ?? "").normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().trim();

// Characters in common, in the longest runs first (Ratcliff-Obershelp).
function inCommon(a: string, b: string): number {
  let [length, endA, endB] = [0, 0, 0];
  let previous = new Array(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i++) {
    const current = new Array(b.length + 1).fill(0);
    for (let j = 1; j <= b.length; j++) {
      if (a[i - 1] !== b[j - 1]) continue;
      current[j] = previous[j - 1] + 1;
      if (current[j] > length) [length, endA, endB] = [current[j], i, j];
    }
    previous = current;
  }
  if (!length) return 0;
  return length +
    inCommon(a.slice(0, endA - length), b.slice(0, endB - length)) +
    inCommon(a.slice(endA), b.slice(endB));
}

// From 0 to 1. Always 0 without a name.
export function similarity(nameA: string | null, nameB: string | null): number {
  const [a, b] = [normalize(nameA), normalize(nameB)];
  if (!a || !b) return 0;
  return a === b ? 1 : (2 * inCommon(a, b)) / (a.length + b.length);
}

function metresBetween(a: Place, b: Place): number {
  const rad = Math.PI / 180;
  const x = (b.lon - a.lon) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
  return 6_371_000 * Math.hypot(x, (b.lat - a.lat) * rad);
}

// Geoapify writes "w" where OpenStreetMap writes "way".
const osmType = (place: Place) => place.osm_type?.[0].toLowerCase();

export function isDuplicate(a: Place, b: Place): boolean {
  if (a.group !== b.group) return false;
  if (a.osm_id !== null && b.osm_id !== null) {
    return a.osm_id === b.osm_id && !!a.osm_type && osmType(a) === osmType(b);
  }
  return metresBetween(a, b) < MAX_METRES && similarity(a.name, b.name) >= MIN_SIMILARITY;
}

// Positions of the kept places that a new one could duplicate. It only narrows the
// search, so positions left behind by a replaced place are harmless.
class Index {
  #positions = new Map<string, number[]>();

  add(position: number, place: Place): void {
    const [x, y] = this.#cell(place);
    for (const key of [this.#osmKey(place), this.#cellKey(place, place.osm_id === null, x, y)]) {
      if (!key) continue;
      const list = this.#positions.get(key);
      if (list) list.push(position);
      else this.#positions.set(key, [position]);
    }
  }

  candidates(place: Place): number[] {
    const osmKey = this.#osmKey(place);
    const keys = osmKey ? [osmKey] : [];
    const [x, y] = this.#cell(place);
    // Two places that both have an OpenStreetMap id are only compared by id.
    for (const isWithoutId of place.osm_id === null ? [true, false] : [true]) {
      for (const dx of [-1, 0, 1]) {
        for (const dy of [-1, 0, 1]) keys.push(this.#cellKey(place, isWithoutId, x + dx, y + dy));
      }
    }
    const found = keys.flatMap((key) => this.#positions.get(key) ?? []);
    return [...new Set(found)].sort((a, b) => a - b);
  }

  #osmKey(place: Place): string | null {
    if (place.osm_id === null || !place.osm_type) return null;
    return `${place.group}/${osmType(place)}${place.osm_id}`;
  }

  #cell = (place: Place) => [Math.floor(place.lat / CELL), Math.floor(place.lon / CELL)];

  #cellKey = (place: Place, isWithoutId: boolean, x: number, y: number) =>
    `${place.group}/${isWithoutId}/${x}/${y}`;
}

export function dedupe(places: Place[]): Place[] {
  const kept: Place[] = [];
  const index = new Index();
  for (const place of places) {
    const twin = index.candidates(place).find((i) => isDuplicate(kept[i], place));
    if (twin === undefined) {
      index.add(kept.length, place);
      kept.push(place);
    } else if (place.source === "geoapify" && kept[twin].source !== "geoapify") {
      index.add(twin, place);
      kept[twin] = place;
    }
  }
  return kept;
}
