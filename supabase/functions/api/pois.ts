import { countCalculation, readPlaces, writePlaces } from "./database.ts";
import { dedupe, type Place } from "./dedupe.ts";
import * as geoapify from "./geoapify.ts";
import { GROUPS, groupsOfCategories, type PoiGroup } from "./groups.ts";
import { HttpError } from "./http.ts";
import * as overpass from "./overpass.ts";
import { type Bbox, bboxOf, type Tile, tileOf, tilesIn } from "./tiles.ts";

// deno-lint-ignore no-explicit-any
function placesOf({ geometry, properties }: any, groups: PoiGroup[]): Place[] {
  const [lon, lat] = geometry.coordinates;
  const raw = properties.datasource?.raw ?? {};
  const name = properties.name ?? null;
  const tags = { ...raw, name: name ?? undefined };
  return groupsOfCategories(properties.categories ?? [], tags, groups).map((group) => ({
    lat,
    lon,
    name,
    group,
    source: "geoapify",
    osm_id: raw.osm_id ?? null,
    osm_type: raw.osm_type ?? null,
    sport: raw.sport ?? null,
  }));
}

// A complement to OpenStreetMap, limited to 500 results: its failure only matters when
// OpenStreetMap does not answer either.
async function searchGeoapify(groups: PoiGroup[], bbox: Bbox): Promise<Place[] | HttpError> {
  const categories = [...new Set(groups.flatMap((group) => GROUPS[group].categories))];
  if (!categories.length) return [];
  try {
    const features = await geoapify.fetchPlaces(categories, bbox);
    return features.flatMap((feature) => placesOf(feature, groups));
  } catch (error) {
    if (error instanceof HttpError) return error;
    throw error;
  }
}

const keyOf = ([x, y]: Tile, group: PoiGroup) => `${x},${y},${group}`;

// `partial`: OpenStreetMap did not answer, so many places are missing.
export async function searchPlaces(
  userId: string,
  bbox: Bbox,
  groups: PoiGroup[],
): Promise<{ pois: object[]; partial: boolean }> {
  const area = tilesIn(bbox);
  const found: Place[] = [];
  const known = new Set<string>();
  for (const { x, y, group, pois } of await readPlaces(area, groups)) {
    known.add(keyOf([x, y], group));
    if (groups.includes(group)) found.push(...pois);
  }
  const missing: { tile: Tile; group: PoiGroup; pois: Place[] }[] = [];
  for (let x = area.x1; x <= area.x2; x++) {
    for (let y = area.y1; y <= area.y2; y++) {
      for (const group of groups) {
        if (!known.has(keyOf([x, y], group))) missing.push({ tile: [x, y], group, pois: [] });
      }
    }
  }

  let partial = false;
  if (missing.length) {
    await countCalculation(userId);
    // Only what is missing: Geoapify caps the number of results, whatever the number of
    // categories.
    const missingBbox = bboxOf(missing.map(({ tile }) => tile));
    const missingGroups = [...new Set(missing.map(({ group }) => group))];
    const [fromGeoapify, openStreetMap] = await Promise.all([
      searchGeoapify(missingGroups, missingBbox),
      overpass.fetchPlaces(missingBbox, missingGroups),
    ]);
    partial = openStreetMap === null;
    if (partial && fromGeoapify instanceof HttpError) throw fromGeoapify;
    // OpenStreetMap first: a place in several groups must be at the same point in each.
    const places = [
      ...(openStreetMap ?? []),
      ...(fromGeoapify instanceof HttpError ? [] : fromGeoapify),
    ];
    // That area can cover tiles that are already known: their places are left out.
    const byKey = new Map(missing.map((entry) => [keyOf(entry.tile, entry.group), entry.pois]));
    for (const place of dedupe(places)) {
      byKey.get(keyOf(tileOf(place.lat, place.lon), place.group))?.push(place);
    }
    // An outage must not pass for an empty neighbourhood during 30 days.
    if (!partial) await writePlaces(missing);
    for (const { pois } of missing) found.push(...pois);
  }

  const [minLon, maxLon] = [Math.min(bbox[0], bbox[2]), Math.max(bbox[0], bbox[2])];
  const [minLat, maxLat] = [Math.min(bbox[1], bbox[3]), Math.max(bbox[1], bbox[3])];
  const pois = found
    .filter(({ lat, lon }) => minLon <= lon && lon <= maxLon && minLat <= lat && lat <= maxLat)
    .map(({ lat, lon, name, group, sport }) => ({ lat, lon, name, group, sport: sport ?? null }));
  return { pois, partial };
}
