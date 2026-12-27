import type { HousingMarker } from "./housing";
import { distanceLabel, metersBetween } from "./pois";

export const MAX_MY_PLACES = 5;
export const MAX_PLACE_NAME_LENGTH = 40;

// A place this person added: a club, a childcare, relatives.
export type MyPlace = {
  id: string;
  name: string;
  address: string;
  lat: number;
  lon: number;
};

// What is said of one to save it.
export type MyPlaceDraft = {
  name: string;
  address: string;
  // Null when the address was typed, and has to be found.
  at: { lat: number; lon: number } | null;
};

export type PlaceTrip = { minutes: number; mode: "walk" | "transit" };

// By coordinates of the place, so that changing its address voids the trips to the
// former one. Null without any route, absent when not known yet.
export type PlaceTrips = Record<string, PlaceTrip | null>;

export type MyPlaceRow = {
  id: string;
  user_id: string;
  name: string;
  resolved_address: string;
  lat: number;
  lon: number;
  created_at: string;
};

export function rowToMyPlace({ id, name, resolved_address, lat, lon }: MyPlaceRow): MyPlace {
  return { id, name, address: resolved_address, lat, lon };
}

export function placeKey({ lat, lon }: Pick<MyPlace, "lat" | "lon">): string {
  return `${lat},${lon}`;
}

// As the crow flies.
export function distanceTo(place: MyPlace, housing: HousingMarker): string {
  return distanceLabel(metersBetween([housing.lon, housing.lat], [place.lon, place.lat]));
}

export const TRIP_MODE_LABELS = { walk: "à pied", transit: "en transports" };

// "Piscine : 12 min à pied", or "Piscine à 610 m" when the time is not known.
export function myPlaceLabel(place: MyPlace, housing: HousingMarker): string {
  const trip = housing.placeTrips[placeKey(place)];
  if (!trip) return `${place.name} à ${distanceTo(place, housing)}`;
  return `${place.name} : ${trip.minutes} min ${TRIP_MODE_LABELS[trip.mode]}`;
}

// The server computes no more trips at once.
const MAX_TRIPS = 20;

export type TripsBatch = { homes: HousingMarker[]; places: MyPlace[] };

// The trips that are not known yet, by groups of housings that lack the same ones. They
// are added to `asked`, so that a failure is only tried again on the next visit.
export function missingTrips(
  housings: HousingMarker[],
  places: MyPlace[],
  asked: Set<string>
): TripsBatch[] {
  const distinct = [...new Map(places.map((place) => [placeKey(place), place])).values()];
  const groups = new Map<string, TripsBatch>();
  for (const housing of housings) {
    const { id } = housing;
    const missing = distinct.filter((place) => {
      const key = placeKey(place);
      return !(key in housing.placeTrips) && !asked.has(`${id} ${key}`);
    });
    if (missing.length === 0) continue;
    missing.forEach((place) => asked.add(`${id} ${placeKey(place)}`));
    const name = missing.map(placeKey).join(";");
    const group = groups.get(name) ?? { homes: [], places: missing };
    group.homes.push(housing);
    groups.set(name, group);
  }
  return [...groups.values()].flatMap((group) => {
    const size = Math.floor(MAX_TRIPS / group.places.length);
    return Array.from({ length: Math.ceil(group.homes.length / size) }, (_, i) => ({
      places: group.places,
      homes: group.homes.slice(i * size, (i + 1) * size),
    }));
  });
}

// What to save for a housing: without the trips to places that are gone.
export function tripsToKeep(
  housing: HousingMarker,
  places: MyPlace[],
  found: PlaceTrips
): PlaceTrips {
  const all = { ...housing.placeTrips, ...found };
  const keys = places.map(placeKey).filter((key) => key in all);
  return Object.fromEntries(keys.map((key) => [key, all[key]]));
}
