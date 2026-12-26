import { useEffect, useRef } from "react";
import { fetchPlaceTrips } from "./api";
import type { HousingMarker } from "./housing";
import { missingTrips, placeKey, tripsToKeep, type MyPlace, type PlaceTrips } from "./my-places";

// Computes the trips that are missing between the housings and the places, and hands over
// all those of each housing. Failures are silent: the distance is shown instead, and the
// next visit tries again.
export function usePlaceTrips(
  housings: HousingMarker[],
  places: MyPlace[],
  onTrips: (housingId: string, trips: PlaceTrips) => void
): void {
  const asked = useRef(new Set<string>());
  // One request after the other: each one already asks for several trips at a time.
  const queue = useRef<Promise<void>>(Promise.resolve());
  const latest = useRef({ housings, places, onTrips });

  useEffect(() => {
    latest.current = { housings, places, onTrips };
  });

  useEffect(() => {
    for (const batch of missingTrips(housings, places, asked.current)) {
      queue.current = queue.current.then(async () => {
        const found = await fetchPlaceTrips(batch.homes, batch.places).catch(() => []);
        batch.homes.forEach(({ id }, home) => {
          const trips = found
            .filter((result) => result.home === home)
            .map(({ place, trip }) => [placeKey(batch.places[place]), trip]);
          // As it is now: it may have been removed, or have received other trips.
          const { housings, places, onTrips } = latest.current;
          const housing = housings.find((h) => h.id === id);
          if (housing && trips.length > 0) {
            onTrips(id, tripsToKeep(housing, places, Object.fromEntries(trips)));
          }
        });
      });
    }
  }, [housings, places]);
}
