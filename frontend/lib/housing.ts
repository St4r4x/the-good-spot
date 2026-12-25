import type { HousingResult } from "./api";
import { isPointInPolygon, type PolygonFeature } from "./geo";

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

export function removeHousingAt(list: HousingMarker[], index: number): HousingMarker[] {
  return list.filter((_, i) => i !== index);
}
