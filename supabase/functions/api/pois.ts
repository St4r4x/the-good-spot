import { countCalculation, readPlaces, writePlaces } from "./database.ts";
import { dedupe, type Place, type PoiGroup } from "./dedupe.ts";
import * as geoapify from "./geoapify.ts";
import * as overpass from "./overpass.ts";
import { type Bbox, bboxOf, type Tile, tileOf, tilesIn } from "./tiles.ts";

// Geoapify's categories. The order matters: a place in two groups goes to the first one.
export const POI_GROUPS: Record<PoiGroup, string[]> = {
  education: ["education.school", "childcare.kindergarten", "education.music_school"],
  sport: [
    "sport.fitness",
    "sport.pitch",
    "sport.sports_centre",
    "sport.horse_riding",
    "activity.sport_club",
  ],
  commerce: [
    "commercial.supermarket",
    "commercial.convenience",
    "commercial.food_and_drink",
    "commercial.marketplace",
  ],
  health: ["healthcare.hospital", "healthcare.clinic_or_praxis", "healthcare.pharmacy"],
  parks: ["leisure.park", "leisure.playground"],
  catering: ["catering.restaurant", "catering.cafe", "catering.bar"],
  public_transport: ["public_transport"],
  culture: [
    "entertainment.culture",
    "entertainment.museum",
    "entertainment.cinema",
    "tourism.sights",
  ],
};

// deno-lint-ignore no-explicit-any
function placeOf({ geometry, properties }: any): Place[] {
  const categories: string[] = properties.categories ?? [];
  const groups = Object.keys(POI_GROUPS) as PoiGroup[];
  const group = groups.find((g) => POI_GROUPS[g].some((c) => categories.includes(c)));
  if (!group) return [];
  const [lon, lat] = geometry.coordinates;
  const raw = properties.datasource?.raw ?? {};
  return [{
    lat,
    lon,
    name: properties.name ?? null,
    group,
    source: "geoapify",
    osm_id: raw.osm_id ?? null,
    osm_type: raw.osm_type ?? null,
    sport: raw.sport ?? null,
  }];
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
    const [features, openStreetMap] = await Promise.all([
      geoapify.fetchPlaces(missingGroups.flatMap((group) => POI_GROUPS[group]), missingBbox),
      overpass.fetchPlaces(missingBbox, missingGroups),
    ]);
    partial = openStreetMap === null;
    // That area can cover tiles that are already known: their places are left out.
    const byKey = new Map(missing.map((entry) => [keyOf(entry.tile, entry.group), entry.pois]));
    for (const place of dedupe([...features.flatMap(placeOf), ...(openStreetMap ?? [])])) {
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
