import type { HousingMarker } from "./housing";
import type { PoiGroup, TravelMode } from "./api";

export type SavedWorkplaces = {
  address1: string;
  address2: string;
  minutes: string;
  modes: TravelMode[];
};

export type WorkplacesRow = {
  user_id: string;
  address1: string;
  address2: string;
  minutes: number;
  modes: string[];
  default_poi_groups: string[];
  updated_at: string;
};

export type HousingSearchRow = {
  id: string;
  user_id: string;
  resolved_address: string;
  lat: number;
  lon: number;
  in_zone: boolean;
  time_to_work1_minutes: number;
  time_to_work2_minutes: number;
  created_at: string;
};

export function workplacesRowToSaved(row: WorkplacesRow): SavedWorkplaces {
  return {
    address1: row.address1,
    address2: row.address2,
    minutes: String(row.minutes),
    modes: row.modes as SavedWorkplaces["modes"],
  };
}

// Set `travelChanged` when addresses or modes changed: it moves updated_at, which
// dates the housings tested before (see housingSearchRowToMarker). "now" is
// resolved by Postgres, so it compares with created_at without clock skew.
export function savedToWorkplacesUpsert(
  saved: SavedWorkplaces,
  userId: string,
  travelChanged = false
) {
  return {
    user_id: userId,
    address1: saved.address1,
    address2: saved.address2,
    minutes: Number(saved.minutes),
    modes: saved.modes,
    ...(travelChanged && { updated_at: "now" }),
  };
}

export function workplacesRowToDefaultPoiGroups(row: WorkplacesRow): PoiGroup[] {
  return row.default_poi_groups as PoiGroup[];
}

// Travel times depend on the addresses and modes, not on the maximum duration.
export function travelInputsChanged(before: SavedWorkplaces, after: SavedWorkplaces): boolean {
  return (
    before.address1 !== after.address1 ||
    before.address2 !== after.address2 ||
    [...before.modes].sort().join() !== [...after.modes].sort().join()
  );
}

// `workplacesUpdatedAt` is when the addresses or modes last changed: a housing
// tested before that has travel times to the previous workplaces.
export function housingSearchRowToMarker(
  row: HousingSearchRow,
  workplacesUpdatedAt?: string
): HousingMarker {
  const outdated =
    workplacesUpdatedAt != null && Date.parse(row.created_at) < Date.parse(workplacesUpdatedAt);
  return {
    id: row.id,
    lat: row.lat,
    lon: row.lon,
    inZone: row.in_zone,
    resolvedAddress: row.resolved_address,
    timeToWork1Minutes: row.time_to_work1_minutes,
    timeToWork2Minutes: row.time_to_work2_minutes,
    ...(outdated && { timesOutdated: true }),
  };
}

export function markerToHousingSearchInsert(marker: HousingMarker, userId: string) {
  return {
    user_id: userId,
    resolved_address: marker.resolvedAddress,
    lat: marker.lat,
    lon: marker.lon,
    in_zone: marker.inZone,
    time_to_work1_minutes: marker.timeToWork1Minutes,
    time_to_work2_minutes: marker.timeToWork2Minutes,
  };
}
