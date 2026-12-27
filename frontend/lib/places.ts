import * as turf from "@turf/turf";
import { ApiError, fetchPois, type Poi, type PoiGroup } from "./api";
import { isPointInPolygon, type PolygonFeature } from "./geo";
import { searchArea, type Outline } from "./pois";
import { asset } from "./site";

// Built by scripts/build-places.mjs, with every place of `area`.
type Index = { date: string; area: Outline };
// `more`: the sports, or the code of a school.
type Row = [lat: number, lon: number, name: string | null, more?: string];

const files = new Map<string, Promise<unknown>>();

// Each file is loaded once, or again after a failure.
export function loadPlacesFile<T>(name: string): Promise<T> {
  const known = files.get(name);
  if (known) return known as Promise<T>;
  const file = (async () => {
    const response = await fetch(asset(`/places/${name}.json`));
    if (!response.ok) throw new Error(`${name}.json: HTTP ${response.status}`);
    return response.json();
  })();
  files.set(name, file);
  file.catch(() => files.delete(name));
  return file;
}

// Null where the site is not published with them, as in development.
const loadIndex = () => loadPlacesFile<Index>("index").catch(() => null);

// When the places were recorded, as YYYY-MM-DD.
export const placesDate = async () => (await loadIndex())?.date ?? null;

// All of them in the region, whatever the zone.
export async function fromFiles(groups: PoiGroup[]): Promise<Poi[]> {
  const lists = await Promise.all(groups.map((group) => loadPlacesFile<Row[]>(group))).catch(() => {
    throw new ApiError("Les lieux n'ont pas pu être chargés. Vérifiez votre connexion.");
  });
  return lists.flatMap((rows, i) =>
    rows.map(([lat, lon, name, more = null]) => {
      const poi = { lat, lon, name, group: groups[i] };
      return poi.group === "school" ? { ...poi, schoolId: more } : { ...poi, sport: more };
    })
  );
}

export type PlaceSearch = {
  // In the zone and further.
  pois: Poi[];
  // Where they are all known. Null when some are missing anywhere.
  within: Outline | null;
  // Some are missing in the zone.
  partial: boolean;
};

export async function searchPlaces(
  zone: PolygonFeature,
  groups: PoiGroup[]
): Promise<PlaceSearch> {
  const index = await loadIndex();
  if (index) {
    const region = turf.polygon([index.area]);
    const inside = turf.coordAll(zone).map(([lon, lat]) => isPointInPolygon([lon, lat], region));
    if (inside.some(Boolean)) {
      const pois = await fromFiles(groups);
      return { pois, within: index.area, partial: !inside.every(Boolean) };
    }
  }
  const area = searchArea(zone);
  const { pois, partial } = await fetchPois(area, groups);
  const within = turf.bboxPolygon(area).geometry.coordinates[0] as Outline;
  return { pois, within: partial ? null : within, partial };
}
