import type { HousingMarker } from "@/lib/housing";
import {
  distanceTo,
  myPlaceLabel,
  placeKey,
  TRIP_MODE_LABELS,
  type MyPlace,
} from "@/lib/my-places";
import { Star } from "lucide-react";

type MyPlaceTimesProps = {
  places: MyPlace[];
  housing: HousingMarker;
  detailed: boolean;
};

// How long it takes to the places this person added.
export function MyPlaceTimes({ places, housing, detailed }: MyPlaceTimesProps) {
  if (places.length === 0) return null;
  return (
    <ul aria-label="Mes lieux" className="flex flex-col gap-1 py-1 text-sm">
      {places.map((place) => {
        const trip = housing.placeTrips[placeKey(place)];
        return (
          <li key={place.id} className="flex items-start gap-1.5">
            <Star aria-hidden className="mt-0.5 size-4 shrink-0" />
            <span className="min-w-0 break-words">
              {trip ? (
                <>
                  {place.name} : <b className="whitespace-nowrap">{trip.minutes} min</b> {TRIP_MODE_LABELS[trip.mode]}
                  {detailed && (
                    <span className="text-muted-foreground">
                      {" "}
                      ({distanceTo(place, housing)} à vol d&apos;oiseau)
                    </span>
                  )}
                </>
              ) : (
                myPlaceLabel(place, housing)
              )}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
