import * as turf from "@turf/turf";
import {
  BusFront,
  Dumbbell,
  GraduationCap,
  Landmark,
  ShoppingBasket,
  Stethoscope,
  Trees,
  UtensilsCrossed,
} from "lucide-react";
import type { Poi, PoiGroup } from "./api";
import { isPointInPolygon, type PolygonFeature } from "./geo";

export const POI_GROUPS_ORDER: PoiGroup[] = [
  "education",
  "sport",
  "commerce",
  "health",
  "parks",
  "catering",
  "public_transport",
  "culture",
];

export const POI_GROUP_LABELS: Record<PoiGroup, string> = {
  education: "Éducation",
  sport: "Sport",
  commerce: "Commerces du quotidien",
  health: "Santé",
  parks: "Parcs & nature",
  catering: "Restauration",
  public_transport: "Transports en commun",
  culture: "Culture & loisirs",
};

export const POI_GROUP_ICONS: Record<PoiGroup, typeof Dumbbell> = {
  education: GraduationCap,
  sport: Dumbbell,
  commerce: ShoppingBasket,
  health: Stethoscope,
  parks: Trees,
  catering: UtensilsCrossed,
  public_transport: BusFront,
  culture: Landmark,
};

const DEFAULT_NAMES: Record<PoiGroup, string> = {
  education: "École",
  sport: "Lieu de sport",
  commerce: "Commerce",
  health: "Établissement de santé",
  parks: "Parc",
  catering: "Restauration",
  public_transport: "Arrêt de transport",
  culture: "Lieu culturel",
};

export const SPORT_LABELS: Record<string, string> = {
  tennis: "Tennis",
  soccer: "Foot",
  padel: "Padel",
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
  if (poi.group !== "sport") return poiLabel(poi);
  return (poi.sport && SPORT_LABELS[poi.sport]) || OTHER_SPORTS_LABEL;
}

export function sportsInZone(pois: Poi[]): string[] {
  const labels = new Set(
    pois.filter((p) => p.group === "sport").map((p) => sportLabel(p))
  );
  const sorted = [...labels]
    .filter((l) => l !== OTHER_SPORTS_LABEL)
    .sort((a, b) => a.localeCompare(b));
  return labels.has(OTHER_SPORTS_LABEL) ? [...sorted, OTHER_SPORTS_LABEL] : sorted;
}

export function filterBySport(pois: Poi[], selectedSports: string[]): Poi[] {
  if (selectedSports.length === 0) return pois;
  return pois.filter(
    (p) => p.group !== "sport" || selectedSports.includes(sportLabel(p))
  );
}

export function poiBbox(zone: PolygonFeature): [number, number, number, number] {
  const [minLon, minLat, maxLon, maxLat] = turf.bbox(zone);
  return [minLon, minLat, maxLon, maxLat];
}

export function poisInZone(pois: Poi[], zone: PolygonFeature): Poi[] {
  return pois.filter((p) => isPointInPolygon([p.lon, p.lat], zone));
}

export function poiLabel(poi: Poi): string {
  return poi.name ?? DEFAULT_NAMES[poi.group];
}

export type NearestPoi = { poi: Poi; distanceMeters: number };

export function nearestPoi(
  point: [number, number],
  pois: Poi[],
  group: PoiGroup
): NearestPoi | null {
  const candidates = pois.filter((p) => p.group === group);
  if (candidates.length === 0) return null;
  let nearest = candidates[0];
  let nearestDistance = turf.distance(point, [nearest.lon, nearest.lat], { units: "meters" });
  for (const candidate of candidates.slice(1)) {
    const distance = turf.distance(point, [candidate.lon, candidate.lat], { units: "meters" });
    if (distance < nearestDistance) {
      nearest = candidate;
      nearestDistance = distance;
    }
  }
  return { poi: nearest, distanceMeters: Math.round(nearestDistance) };
}
