import * as turf from "@turf/turf";
import { ApiError, fetchPois, type Poi, type PoiGroup, type PoiSearch } from "./api";
import { isPointInPolygon, type PolygonFeature } from "./geo";
import { searchArea } from "./pois";
import { asset } from "./site";

// Built by scripts/build-places.mjs: the places of `area`, an outline as [lon, lat].
type Index = { date: string; area: [number, number][] };
type Row = [lat: number, lon: number, name: string | null, sport?: string];

const files = new Map<string, Promise<unknown>>();

// Each file is loaded once, or again after a failure.
function load<T>(name: string): Promise<T> {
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
const loadIndex = () => load<Index>("index").catch(() => null);

// When the places were recorded, as YYYY-MM-DD.
export const placesDate = async () => (await loadIndex())?.date ?? null;

async function fromFiles(zone: PolygonFeature, groups: PoiGroup[]): Promise<Poi[]> {
  const [minLon, minLat, maxLon, maxLat] = searchArea(zone);
  const lists = await Promise.all(groups.map((group) => load<Row[]>(group))).catch(() => {
    throw new ApiError("Les lieux n'ont pas pu être chargés. Vérifiez votre connexion.");
  });
  return lists.flatMap((rows, i) =>
    rows
      .filter(([lat, lon]) => minLat <= lat && lat <= maxLat && minLon <= lon && lon <= maxLon)
      .map(([lat, lon, name, sport = null]) => ({ lat, lon, name, group: groups[i], sport }))
  );
}

// The places in the zone and near it.
export async function searchPlaces(zone: PolygonFeature, groups: PoiGroup[]): Promise<PoiSearch> {
  const index = await loadIndex();
  if (!index) return fetchPois(searchArea(zone), groups);
  const region = turf.polygon([index.area]);
  const isInside = (lon: number, lat: number) => isPointInPolygon([lon, lat], region);

  const corners = turf.coordAll(zone).map(([lon, lat]) => isInside(lon, lat));
  if (corners.every(Boolean)) return { pois: await fromFiles(zone, groups), partial: false };
  if (!corners.some(Boolean)) return fetchPois(searchArea(zone), groups);

  // Across the border of the region.
  const [pois, others] = await Promise.all([
    fromFiles(zone, groups),
    fetchPois(searchArea(zone), groups).catch((): PoiSearch => ({ pois: [], partial: true })),
  ]);
  const beyond = others.pois.filter(({ lon, lat }) => !isInside(lon, lat));
  return { pois: [...pois, ...beyond], partial: others.partial };
}
