import { splitAddress } from "./address";
import type { HousingResult } from "./api";
import { isPointInPolygon, type PolygonFeature } from "./geo";
import { NO_DETAILS, type HousingDetails } from "./housing-details";
import type { Itinerary } from "./itinerary";
import type { PlaceTrips } from "./my-places";
import { ofTown } from "./town";

export type HousingMarker = {
  id: string;
  lat: number;
  lon: number;
  inZone: boolean;
  resolvedAddress: string;
  timeToWork1Minutes: number;
  timeToWork2Minutes: number;
  // How to get to each workplace. Null when only the duration is known.
  itineraries: [Itinerary | null, Itinerary | null];
  // Set when the workplaces, travel modes or hours changed after this housing was
  // tested: its travel times no longer describe the current situation.
  timesOutdated?: boolean;
  details: HousingDetails;
  // Sold before anyone lived in it.
  isNew: boolean;
  // How far from the address it can be. Null when it is that address.
  locationMeters: number | null;
  // To the places this person added.
  placeTrips: PlaceTrips;
};

// Before it is saved.
export type NewHousing = Omit<HousingMarker, "id">;

// All that is needed to look for what is around.
export type Home = Pick<HousingMarker, "lat" | "lon" | "resolvedAddress">;

// Further than that, the schools and the shops around would be those of another district: all that
// is known is the town.
export const MAX_METERS = 500;

export const isTownOnly = ({ locationMeters }: Pick<HousingMarker, "locationMeters">) =>
  locationMeters !== null && locationMeters > MAX_METERS;

// How to name it. A listing seldom gives more than what is near.
export function splitHome({
  resolvedAddress,
  locationMeters,
}: Pick<HousingMarker, "resolvedAddress" | "locationMeters">): { street: string; town: string | null } {
  const { street, town } = splitAddress(resolvedAddress);
  if (town && isTownOnly({ locationMeters })) return { street: `Centre ${ofTown(town)}`, town: null };
  const isNumbered = /^\d/.test(street);
  return { street: locationMeters !== null && isNumbered ? `Près du ${street}` : street, town };
}

// The outline of the zone is a few minutes off, a trip is not: the outline only
// decides when the trips are outdated.
function isInZone(
  h: Omit<NewHousing, "inZone">,
  intersection: PolygonFeature | null,
  limits: [number, number]
): boolean {
  if (!intersection) return false;
  if (h.timesOutdated) return isPointInPolygon([h.lon, h.lat], intersection);
  return h.timeToWork1Minutes <= limits[0] && h.timeToWork2Minutes <= limits[1];
}

export function buildHousingMarker(
  result: HousingResult,
  intersection: PolygonFeature | null,
  limits: [number, number]
): NewHousing {
  const marker = {
    lat: result.lat,
    lon: result.lon,
    resolvedAddress: result.resolved_address,
    timeToWork1Minutes: result.time_to_work1_minutes,
    timeToWork2Minutes: result.time_to_work2_minutes,
    itineraries: [result.trip_to_work1, result.trip_to_work2] as HousingMarker["itineraries"],
    details: NO_DETAILS,
    isNew: false,
    locationMeters: null,
    placeTrips: {},
  };
  return { ...marker, inZone: isInZone(marker, intersection, limits) };
}

// Applies a newly computed zone to already tested housings. `outdated` means
// the workplaces or modes changed, so the stored travel times no longer apply.
export function refreshHousing(
  list: HousingMarker[],
  intersection: PolygonFeature | null,
  limits: [number, number],
  outdated: boolean
): HousingMarker[] {
  return list.map((h) => {
    const refreshed = { ...h, timesOutdated: h.timesOutdated || outdated };
    return { ...refreshed, inZone: isInZone(refreshed, intersection, limits) };
  });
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
