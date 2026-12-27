import type { HousingMarker, NewHousing } from "./housing";
import { parseListingUrl, type HousingDetails } from "./housing-details";
import type { PoiGroup, TravelMode } from "./api";
import type { Itinerary } from "./itinerary";
import type { PlaceTrips } from "./my-places";
import { knownGroups } from "./pois";

export const DEFAULT_ARRIVAL = "09:00";

export type TravelSettings = {
  minutes: string;
  modes: TravelMode[];
  // "09:00". Only public transport depends on it.
  arriveAt: string;
};

export type SavedWorkplaces = TravelSettings & {
  // First names, when given.
  name1?: string;
  name2?: string;
  address1: string;
  address2: string;
  // Only set when the second workplace has its own settings; otherwise
  // `minutes` and `modes` apply to both.
  settings2?: TravelSettings;
};

export const EMPTY_SEARCH: SavedWorkplaces = {
  address1: "",
  address2: "",
  minutes: "30",
  modes: ["transit"],
  arriveAt: DEFAULT_ARRIVAL,
};

export type WorkplacesRow = {
  user_id: string;
  // Null, or absent before migration 0004: no name given.
  name1?: string | null;
  name2?: string | null;
  address1: string;
  address2: string;
  minutes: number;
  modes: string[];
  // Null, or absent before migration 0002: same as the first workplace.
  minutes2?: number | null;
  modes2?: string[] | null;
  // Null, or absent before migration 0006: 09:00, and same as the first one.
  arrive_at?: string | null;
  arrive_at2?: string | null;
  default_poi_groups: string[];
  // Null, or absent before migration 0012: to buy or to rent.
  goal?: string | null;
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
  // When its travel times were last computed.
  created_at: string;
  // Absent before migration 0003.
  status?: HousingDetails["status"];
  price?: number | null;
  surface?: number | null;
  listing_url?: string | null;
  notes?: string | null;
  // Absent before migration 0006.
  trip1?: Itinerary | null;
  trip2?: Itinerary | null;
  // Null, or absent before migration 0008: nothing computed yet.
  place_trips?: PlaceTrips | null;
  // Absent before migration 0009.
  is_new?: boolean;
  // Null, or absent before migration 0011: the address was given.
  location_meters?: number | null;
};

export function workplacesRowToSaved(row: WorkplacesRow): SavedWorkplaces {
  const arriveAt = row.arrive_at ?? DEFAULT_ARRIVAL;
  return {
    ...(row.name1 && { name1: row.name1 }),
    ...(row.name2 && { name2: row.name2 }),
    address1: row.address1,
    address2: row.address2,
    minutes: String(row.minutes),
    modes: row.modes as TravelMode[],
    arriveAt,
    ...(row.minutes2 != null &&
      row.modes2 != null && {
        settings2: {
          minutes: String(row.minutes2),
          modes: row.modes2 as TravelMode[],
          arriveAt: row.arrive_at2 ?? arriveAt,
        },
      }),
  };
}

// Settings that apply to each workplace, shared or not.
export function travelSettings(saved: SavedWorkplaces): [TravelSettings, TravelSettings] {
  const first = { minutes: saved.minutes, modes: saved.modes, arriveAt: saved.arriveAt };
  return [first, saved.settings2 ?? first];
}

// Set `travelChanged` when addresses, modes or hours changed: it moves updated_at, which
// dates the housings tested before (see housingSearchRowToMarker). "now" is
// resolved by Postgres, so it compares with created_at without clock skew.
export function savedToWorkplacesUpsert(
  saved: SavedWorkplaces,
  userId: string,
  travelChanged = false
) {
  return {
    user_id: userId,
    name1: saved.name1?.trim() || null,
    name2: saved.name2?.trim() || null,
    address1: saved.address1,
    address2: saved.address2,
    minutes: Number(saved.minutes),
    modes: saved.modes,
    arrive_at: saved.arriveAt,
    minutes2: saved.settings2 ? Number(saved.settings2.minutes) : null,
    modes2: saved.settings2?.modes ?? null,
    arrive_at2: saved.settings2?.arriveAt ?? null,
    ...(travelChanged && { updated_at: "now" }),
  };
}

export function workplacesRowToDefaultPoiGroups(row: WorkplacesRow): PoiGroup[] {
  return knownGroups(row.default_poi_groups);
}

// Travel times depend on the addresses, the modes and, for public transport, the
// hour. Not on the maximum duration.
export function travelInputsChanged(before: SavedWorkplaces, after: SavedWorkplaces): boolean {
  const travelByWorkplace = (saved: SavedWorkplaces) =>
    travelSettings(saved)
      .map(({ modes, arriveAt }) => [...modes].sort().join() + (modes.includes("transit") ? arriveAt : ""))
      .join("|");
  return (
    before.address1 !== after.address1 ||
    before.address2 !== after.address2 ||
    travelByWorkplace(before) !== travelByWorkplace(after)
  );
}

// The zone also depends on the durations, which travel times do not.
export function zoneInputsChanged(before: SavedWorkplaces, after: SavedWorkplaces): boolean {
  const durations = (saved: SavedWorkplaces) =>
    travelSettings(saved)
      .map(({ minutes }) => Number(minutes))
      .join();
  return travelInputsChanged(before, after) || durations(before) !== durations(after);
}

// `workplacesUpdatedAt` is when the addresses, modes or hours last changed: a housing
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
    itineraries: [row.trip1 ?? null, row.trip2 ?? null],
    details: {
      status: row.status ?? null,
      price: row.price ?? null,
      surface: row.surface ?? null,
      listingUrl: row.listing_url ? parseListingUrl(row.listing_url) : null,
      notes: row.notes ?? null,
    },
    isNew: row.is_new ?? false,
    locationMeters: row.location_meters ?? null,
    placeTrips: row.place_trips ?? {},
    ...(outdated && { timesOutdated: true }),
  };
}

function testResultColumns(marker: NewHousing) {
  return {
    resolved_address: marker.resolvedAddress,
    lat: marker.lat,
    lon: marker.lon,
    in_zone: marker.inZone,
    time_to_work1_minutes: marker.timeToWork1Minutes,
    time_to_work2_minutes: marker.timeToWork2Minutes,
    trip1: marker.itineraries[0],
    trip2: marker.itineraries[1],
    location_meters: marker.locationMeters,
  };
}

export function markerToHousingSearchInsert(marker: NewHousing, userId: string) {
  return {
    user_id: userId,
    ...testResultColumns(marker),
    ...detailsToHousingUpdate(marker.details),
    is_new: marker.isNew,
  };
}

// Moves created_at so the new times count as up to date (see
// housingSearchRowToMarker), and leaves the housing's details alone.
export function markerToRetestUpdate(marker: NewHousing) {
  return { ...testResultColumns(marker), created_at: "now" };
}

export function detailsToHousingUpdate({ listingUrl, ...sameNames }: Partial<HousingDetails>) {
  return { ...sameNames, ...(listingUrl !== undefined && { listing_url: listingUrl }) };
}
