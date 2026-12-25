import type { HousingResult } from "./api";
import { isPointInPolygon, type PolygonFeature } from "./geo";
import { NO_DETAILS, type HousingDetails } from "./housing-details";

export type HousingMarker = {
  id?: string;
  lat: number;
  lon: number;
  inZone: boolean;
  resolvedAddress: string;
  timeToWork1Minutes: number;
  timeToWork2Minutes: number;
  // Set when the workplaces or travel modes changed after this housing was
  // tested: its travel times no longer describe the current situation.
  timesOutdated?: boolean;
  details: HousingDetails;
};

export function buildHousingMarker(
  result: HousingResult,
  intersection: PolygonFeature | null
): HousingMarker {
  return {
    lat: result.lat,
    lon: result.lon,
    resolvedAddress: result.resolved_address,
    inZone: intersection ? isPointInPolygon([result.lon, result.lat], intersection) : false,
    timeToWork1Minutes: result.time_to_work1_minutes,
    timeToWork2Minutes: result.time_to_work2_minutes,
    details: NO_DETAILS,
  };
}

// Applies a newly computed zone to already tested housings. `outdated` means
// the workplaces or modes changed, so the stored travel times no longer apply.
export function refreshHousing(
  list: HousingMarker[],
  intersection: PolygonFeature | null,
  outdated: boolean
): HousingMarker[] {
  return list.map((h) => ({
    ...h,
    inZone: intersection ? isPointInPolygon([h.lon, h.lat], intersection) : false,
    timesOutdated: h.timesOutdated || outdated,
  }));
}

export function totalMinutes(h: HousingMarker): number {
  return h.timeToWork1Minutes + h.timeToWork2Minutes;
}

export function gapMinutes(h: HousingMarker): number {
  return Math.abs(h.timeToWork1Minutes - h.timeToWork2Minutes);
}

export const HOUSING_SORT_LABELS = {
  added: "Ordre d'ajout",
  total: "Trajet total",
  gap: "Écart entre les trajets",
  price: "Prix",
} as const;

export type HousingSort = keyof typeof HOUSING_SORT_LABELS;

// Values to compare in turn, smallest first. Infinity when unknown.
function sortValues(h: HousingMarker, sort: HousingSort): number[] {
  if (sort === "price") return [h.details.price ?? Infinity];
  if (h.timesOutdated) return [Infinity];
  const values = [totalMinutes(h), gapMinutes(h)];
  return sort === "gap" ? values.reverse() : values;
}

// Indexes of the list in the order to show them, rejected housings last.
export function housingOrder(list: HousingMarker[], sort: HousingSort): number[] {
  const indexes = list.map((_, i) => i);
  if (sort === "added") return indexes;
  const keys = list.map((h) => [
    h.details.status === "rejected" ? 1 : 0,
    ...sortValues(h, sort),
  ]);
  return indexes.sort((a, b) => {
    const i = keys[a].findIndex((value, k) => value !== keys[b][k]);
    return i === -1 ? 0 : keys[a][i] - keys[b][i];
  });
}
