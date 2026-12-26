import type { HousingMarker } from "@/lib/housing";
import { distanceTo, placeKey, TRIP_MODE_LABELS, type MyPlace } from "@/lib/my-places";

// How long it takes from a housing to a place this person added.
export function MyPlaceTime({ place, housing }: { place: MyPlace; housing: HousingMarker }) {
  const trip = housing.placeTrips[placeKey(place)];
  const distance = `${distanceTo(place, housing)} à vol d'oiseau`;
  if (!trip) return distance;
  return (
    <>
      <b className="whitespace-nowrap">{trip.minutes} min</b> {TRIP_MODE_LABELS[trip.mode]}
      <span className="text-muted-foreground"> ({distance})</span>
    </>
  );
}
