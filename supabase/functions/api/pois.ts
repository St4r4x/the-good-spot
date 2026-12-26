import { countCalculation, readPlaces, writePlaces } from "./database.ts";
import { fetchPlaces, MAX_PLACES } from "./geoapify.ts";
import { GROUPS, groupsOfCategories, type PoiGroup } from "./groups.ts";
import { type Bbox, bboxOf, type Tile, tileOf, tilesIn } from "./tiles.ts";

export type Place = {
  lat: number;
  lon: number;
  name: string | null;
  group: PoiGroup;
  sport: string | null;
};

// deno-lint-ignore no-explicit-any
function placesOf({ geometry, properties }: any, groups: PoiGroup[]): Place[] {
  const [lon, lat] = geometry.coordinates;
  const raw = properties.datasource?.raw ?? {};
  const name = properties.name ?? null;
  const tags = { ...raw, name: name ?? undefined };
  return groupsOfCategories(properties.categories ?? [], tags, groups)
    .map((group) => ({ lat, lon, name, group, sport: raw.sport ?? null }));
}

const keyOf = ([x, y]: Tile, group: PoiGroup) => `${x},${y},${group}`;

// The site comes with the places of Île-de-France: this is for elsewhere.
// `partial`: some places are missing, because there are too many or because Geoapify does
// not know this type.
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
    const categories = [...new Set(missingGroups.flatMap((group) => GROUPS[group].categories))];
    const features = categories.length ? await fetchPlaces(categories, missingBbox) : [];
    partial = features.length >= MAX_PLACES ||
      missingGroups.some((group) => !GROUPS[group].categories.length);
    // That area can cover tiles that are already known: their places are left out.
    const byKey = new Map(missing.map((entry) => [keyOf(entry.tile, entry.group), entry.pois]));
    for (const place of features.flatMap((feature) => placesOf(feature, missingGroups))) {
      byKey.get(keyOf(tileOf(place.lat, place.lon), place.group))?.push(place);
    }
    // What is missing must not pass for an empty neighbourhood during 30 days.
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
