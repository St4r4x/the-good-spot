import { PersonBadge } from "@/components/person-badge";
import type { TravelMode } from "@/lib/api";
import {
  formatHour,
  isRide,
  lineColors,
  RIDE_NAMES,
  stepLabels,
  transfersLabel,
  type Itinerary,
  type Ride,
} from "@/lib/itinerary";
import type { Person } from "@/lib/people";
import { cn } from "@/lib/utils";
import { ChevronRight, Footprints } from "lucide-react";
import { Fragment } from "react";

// Public transport is only named when its lines are missing.
const MODE_LABELS: Record<TravelMode, string> = {
  transit: "En transports",
  walk: "À pied",
  bicycle: "À vélo",
  drive: "En voiture",
};

// The kind is always written: the colour never stands alone.
function Line({ ride }: { ride: Ride }) {
  return (
    <span className="whitespace-nowrap">
      {RIDE_NAMES[ride.kind]}
      {ride.line && (
        <>
          {" "}
          <span
            style={lineColors(ride)}
            className="inline-block min-w-5 rounded-full bg-foreground px-1.5 text-center leading-5 font-bold text-card"
          >
            {ride.line}
          </span>
        </>
      )}
    </span>
  );
}

type ItinerariesProps = {
  // Null when only the duration of the trip is known.
  itineraries: [Itinerary | null, Itinerary | null];
};

// The lines to take, under each person's duration.
export function ItineraryLines({ itineraries }: ItinerariesProps) {
  return (
    <div className="flex justify-between gap-4 text-xs">
      {itineraries.map((itinerary, i) => {
        const rides = itinerary?.legs.filter(isRide) ?? [];
        return (
          <div
            key={i}
            className={cn("flex min-w-0 flex-1 flex-col gap-0.5", i === 1 && "items-end text-right")}
          >
            {itinerary && rides.length === 0 && MODE_LABELS[itinerary.mode]}
            {itinerary && rides.length > 0 && (
              <>
                <span
                  className={cn(
                    "flex flex-wrap items-center gap-x-0.5 gap-y-1",
                    i === 1 && "justify-end"
                  )}
                >
                  {rides.map((ride, k) => (
                    <Fragment key={k}>
                      {k > 0 && (
                        <>
                          <ChevronRight aria-hidden className="size-3.5 text-muted-foreground" />
                          <span className="sr-only">, puis </span>
                        </>
                      )}
                      <Line ride={ride} />
                    </Fragment>
                  ))}
                </span>
                <span className="text-muted-foreground">
                  {transfersLabel(itinerary.transfers ?? 0)}
                </span>
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}

function Steps({ itinerary, label }: { itinerary: Itinerary; label: string }) {
  const labels = stepLabels(itinerary);
  return (
    <ol aria-label={label} className="flex flex-col gap-2 pl-8 text-xs">
      {itinerary.legs.map((step, k) => (
        <li key={k} className="flex items-start justify-between gap-3">
          {isRide(step) ? (
            <span className="flex min-w-0 flex-col gap-0.5">
              <span>
                <Line ride={step} />
                {labels[k] && ` ${labels[k]}`}
              </span>
              <span className="text-muted-foreground">
                de {step.from} à {step.to}
                {step.wait_minutes > 0 && `, après ${step.wait_minutes} min d'attente`}
              </span>
            </span>
          ) : (
            <span className="flex min-w-0 items-center gap-1.5 leading-5 text-muted-foreground">
              <Footprints aria-hidden className="size-3.5 shrink-0" />
              {labels[k]}
            </span>
          )}
          <span className="shrink-0 leading-5 font-semibold tabular-nums">{step.minutes} min</span>
        </li>
      ))}
    </ol>
  );
}

type ItineraryStepsProps = ItinerariesProps & {
  times: [number, number];
  people: [Person, Person];
};

// The same trips step by step, in an open sheet.
export function ItinerarySteps({ itineraries, times, people }: ItineraryStepsProps) {
  return (
    <div className="flex flex-col gap-4 py-2">
      {itineraries.map(
        (itinerary, i) =>
          itinerary && (
            <div key={i} className="flex flex-col gap-2">
              <h3 className="flex items-center gap-2 text-sm font-semibold">
                <PersonBadge person={people[i]} index={i as 0 | 1} />
                <span>
                  <span className="sr-only">{people[i].label} : </span>
                  {itinerary.departure && itinerary.arrival
                    ? `Départ ${formatHour(itinerary.departure)}, arrivée ${formatHour(itinerary.arrival)}`
                    : `${MODE_LABELS[itinerary.mode]}, ${times[i]} min`}
                </span>
              </h3>
              {itinerary.legs.length > 0 && (
                <Steps itinerary={itinerary} label={`Trajet de ${people[i].label}`} />
              )}
            </div>
          )
      )}
    </div>
  );
}
