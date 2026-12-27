import * as turf from "@turf/turf";
import {
  Baby,
  Beef,
  BusFront,
  CircleDot,
  Croissant,
  Dumbbell,
  GraduationCap,
  Landmark,
  ShoppingBasket,
  ShoppingCart,
  Stethoscope,
  Store,
  ToyBrick,
  Trees,
  Trophy,
  UtensilsCrossed,
  WavesLadder,
} from "lucide-react";
import type { Poi, PoiGroup } from "./api";
import { isPointInPolygon, type PolygonFeature } from "./geo";

// Every type of place, by theme, in the order they are listed.
export const POI_THEMES: { label: string; groups: PoiGroup[] }[] = [
  { label: "Enfants", groups: ["school", "childcare", "playground"] },
  { label: "Courses", groups: ["market", "grocery", "supermarket", "bakery", "food_shop"] },
  { label: "Sport", groups: ["padel", "gym", "pool", "sport"] },
  { label: "Quartier", groups: ["parks", "catering", "health", "public_transport", "culture"] },
];

const ALL_GROUPS = POI_THEMES.flatMap((theme) => theme.groups);

// Offered on the map without opening the full list.
const MAIN_GROUPS: PoiGroup[] = ["school", "parks", "market", "grocery", "padel", "sport"];

// The filters in sight: those that were in use at first, which stay where they are, then
// the main ones and the others that are in use.
export function visibleGroups(selected: PoiGroup[], first: PoiGroup[] = []): PoiGroup[] {
  return [...new Set([...knownGroups(first), ...MAIN_GROUPS, ...knownGroups(selected)])];
}

// In the order of the list, whatever the order they were picked in.
export function knownGroups(names: string[]): PoiGroup[] {
  return ALL_GROUPS.filter((group) => names.includes(group));
}

// From this zoom, a neighbourhood fills the screen: shops and parks are shown
// even when no filter was chosen.
export const CLOSE_UP_ZOOM = 15;

const CLOSE_UP_GROUPS: PoiGroup[] = ["market", "grocery", "supermarket", "bakery", "parks"];
const NO_GROUPS: PoiGroup[] = [];

export function shownPoiGroups(selected: PoiGroup[], isCloseUp: boolean): PoiGroup[] {
  if (selected.length > 0) return selected;
  return isCloseUp ? CLOSE_UP_GROUPS : NO_GROUPS;
}

export const POI_GROUP_LABELS: Record<PoiGroup, string> = {
  school: "École",
  childcare: "Crèche",
  playground: "Aire de jeux",
  parks: "Parc",
  market: "Marché",
  grocery: "Épicerie",
  supermarket: "Supermarché",
  bakery: "Boulangerie",
  food_shop: "Commerce de bouche",
  padel: "Padel",
  gym: "Salle de sport",
  pool: "Piscine",
  sport: "Sport",
  health: "Santé",
  catering: "Restaurant, café",
  public_transport: "Transports",
  culture: "Culture",
};

export const POI_GROUP_ICONS: Record<PoiGroup, typeof Dumbbell> = {
  school: GraduationCap,
  childcare: Baby,
  playground: ToyBrick,
  parks: Trees,
  market: Store,
  grocery: ShoppingBasket,
  supermarket: ShoppingCart,
  bakery: Croissant,
  food_shop: Beef,
  padel: CircleDot,
  gym: Dumbbell,
  pool: WavesLadder,
  sport: Trophy,
  health: Stethoscope,
  catering: UtensilsCrossed,
  public_transport: BusFront,
  culture: Landmark,
};

export const SPORT_LABELS: Record<string, string> = {
  tennis: "Tennis",
  soccer: "Foot",
  padel: "Padel",
  paddle_tennis: "Padel",
  basketball: "Basket",
  multi: "Terrain multisports",
  swimming: "Natation",
  athletics: "Athlétisme",
  climbing: "Escalade",
  volleyball: "Volley",
  badminton: "Badminton",
  table_tennis: "Tennis de table",
};

const OTHER_SPORTS_LABEL = "Autres sports";

export function sportLabels(poi: Poi): string[] {
  const segments = (poi.sport ?? "")
    .split(";")
    .map((s) => s.trim())
    .filter(Boolean);
  if (segments.length === 0) return [OTHER_SPORTS_LABEL];
  return [...new Set(segments.map((s) => SPORT_LABELS[s] ?? OTHER_SPORTS_LABEL))];
}

export function sportLabel(poi: Poi): string {
  if (poi.group !== "sport") return POI_GROUP_LABELS[poi.group];
  return sportLabels(poi).join(", ");
}

export function sportsInZone(pois: Poi[]): string[] {
  const labels = new Set(
    pois.filter((p) => p.group === "sport").flatMap((p) => sportLabels(p))
  );
  const sorted = [...labels]
    .filter((l) => l !== OTHER_SPORTS_LABEL)
    .sort((a, b) => a.localeCompare(b));
  return labels.has(OTHER_SPORTS_LABEL) ? [...sorted, OTHER_SPORTS_LABEL] : sorted;
}

export function filterBySport(pois: Poi[], selectedSports: string[]): Poi[] {
  if (selectedSports.length === 0) return pois;
  return pois.filter(
    (p) => p.group !== "sport" || sportLabels(p).some((l) => selectedSports.includes(l))
  );
}

// As [minLon, minLat, maxLon, maxLat].
export type Area = [number, number, number, number];
type Position = [lon: number, lat: number];
// A closed ring.
export type Outline = Position[];

const METERS_PER_DEGREE = 111_195;
// The nearest school of a housing can be just outside the shared zone.
const MARGIN_METERS = 2000;

const cosine = (lat: number) => Math.cos((lat * Math.PI) / 180);

// Exact enough within a city, and quick: a zone can hold thousands of places.
export function metersBetween([lon1, lat1]: Position, [lon2, lat2]: Position): number {
  return METERS_PER_DEGREE * Math.hypot((lon2 - lon1) * cosine((lat1 + lat2) / 2), lat2 - lat1);
}

// Where places are looked for: the zone and its surroundings.
export function searchArea(zone: PolygonFeature): Area {
  const [minLon, minLat, maxLon, maxLat] = turf.bbox(zone);
  const lat = MARGIN_METERS / METERS_PER_DEGREE;
  const lon = lat / cosine(maxLat);
  return [minLon - lon, minLat - lat, maxLon + lon, maxLat + lat].map((degrees) =>
    Number(degrees.toFixed(5))
  ) as Area;
}

export function poisInZone(pois: Poi[], zone: PolygonFeature): Poi[] {
  // A large zone is made of hundreds of islands: only looks at those around each place.
  const islands = turf.flatten(zone).features.map((island) => ({ island, box: turf.bbox(island) }));
  return pois.filter(({ lon, lat }) =>
    islands.some(
      ({ island, box: [minLon, minLat, maxLon, maxLat] }) =>
        minLon <= lon && lon <= maxLon && minLat <= lat && lat <= maxLat &&
        isPointInPolygon([lon, lat], island)
    )
  );
}

export function poiLabel(poi: Poi): string {
  return poi.name ?? sportLabel(poi);
}

// A place can come once for each of its groups: it is drawn once, as the most
// precise one.
export function distinctPlaces(pois: Poi[]): Poi[] {
  const places = new Map<string, Poi>();
  for (const poi of pois) {
    const key = `${poi.lat},${poi.lon},${poi.name}`;
    const other = places.get(key);
    if (!other || other.group === "sport") places.set(key, poi);
  }
  return [...places.values()];
}

// Negative outside.
function metersToOutline(point: Position, outline: Outline): number {
  const meters = turf.pointToLineDistance(point, turf.lineString(outline), {
    units: "meters",
    method: "planar",
  });
  return isPointInPolygon(point, turf.polygon([outline])) ? meters : -1;
}

// Without a place, there is none within this distance.
export type NearestPlace = { group: PoiGroup; poi: Poi | null; meters: number };

// As the crow flies. Says nothing about a group when a nearer place could be outside the
// outline `within` which its places are known.
export function nearestPlaces(
  point: Position,
  pois: Poi[],
  groups: PoiGroup[],
  within: Partial<Record<PoiGroup, Outline>>
): NearestPlace[] {
  // Most groups have the same outline.
  const reaches = new Map<Outline, number>();
  const nearest = new Map<PoiGroup, NearestPlace>();
  for (const group of groups) {
    const outline = within[group];
    if (!outline) continue;
    const meters = reaches.get(outline) ?? metersToOutline(point, outline);
    reaches.set(outline, meters);
    nearest.set(group, { group, poi: null, meters });
  }
  for (const poi of pois) {
    const best = nearest.get(poi.group);
    if (!best) continue;
    const meters = metersBetween(point, [poi.lon, poi.lat]);
    if (meters <= best.meters) nearest.set(poi.group, { group: poi.group, poi, meters });
  }
  return [...nearest.values()].flatMap((place) => {
    if (place.poi) return [place];
    const meters = Math.floor(place.meters / 1000) * 1000;
    return meters > 0 ? [{ ...place, meters }] : [];
  });
}

export function distanceLabel(meters: number): string {
  if (meters < 995) return `${Math.max(10, Math.round(meters / 10) * 10)} m`;
  const digits = meters < 9950 ? 1 : 0;
  return `${(meters / 1000).toLocaleString("fr-FR", { maximumFractionDigits: digits })} km`;
}

// "École à 200 m", or "Padel à plus de 5 km".
export function nearestLabel({ group, poi, meters }: NearestPlace): string {
  return `${POI_GROUP_LABELS[group]} à ${poi ? "" : "plus de "}${distanceLabel(meters)}`;
}
