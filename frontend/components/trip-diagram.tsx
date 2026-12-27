import { PersonBadge } from "@/components/person-badge";
import type { Person } from "@/lib/people";
import { minutesLabel, tripPositions, tripTimes, tripVerdict, type HomeTrips } from "@/lib/trip";
import { cn } from "@/lib/utils";
import { House } from "lucide-react";

type TripDiagramProps = {
  times: [number, number];
  limits: [number, number];
  people: [Person, Person];
};

// The house in the middle, each person's trip on their side and a mark where
// their maximum is.
function TripDiagram({ times, limits, people, className }: TripDiagramProps & { className: string }) {
  const positions = tripPositions(times, limits);
  return (
    <div aria-hidden className={cn("flex h-6 min-w-0 flex-1", className)}>
      {([0, 1] as const).map((i) => {
        // Both sides are drawn from the house outwards.
        const from = i === 0 ? "right" : "left";
        const at = (share: number) => ({ [from]: `${share * 100}%` });
        return (
          <div key={i} className="relative flex-1">
            <span
              className="absolute top-1/2 border-t-2 border-dotted border-input"
              style={{ [from]: 0, width: `${positions.limits[i] * 100}%` }}
            />
            <span className="absolute inset-y-1 w-0.5 bg-input" style={at(positions.limits[i])} />
            <span
              className={cn(
                "absolute top-1/2 h-1 -translate-y-1/2 rounded-full",
                i === 0 ? "bg-person1-deep" : "bg-person2-deep"
              )}
              style={{ [from]: 0, width: `${positions.trips[i] * 100}%` }}
            />
            <span
              className={cn("absolute top-0", i === 0 ? "translate-x-1/2" : "-translate-x-1/2")}
              style={at(positions.trips[i])}
            >
              <PersonBadge person={people[i]} index={i} />
            </span>
            {i === 1 && (
              <span className="absolute top-0 left-0 z-10 flex size-6 -translate-x-1/2 items-center justify-center rounded-md border-2 border-foreground bg-card">
                <House className="size-3.5" />
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}

type TripsProps = {
  housing: HomeTrips;
  limits: [number, number];
  people: [Person, Person];
};

function Time({ children, person }: { children: string; person: Person }) {
  return (
    <span className="shrink-0 font-bold whitespace-nowrap tabular-nums">
      <span className="sr-only">{person.label} : </span>
      {children}
    </span>
  );
}

export function Verdict({ housing, limits, people, className }: TripsProps & { className?: string }) {
  return (
    <span
      className={cn(
        "text-sm font-semibold",
        housing.inZone ? "text-primary" : "text-destructive",
        className
      )}
    >
      {tripVerdict(housing, limits, people)}
    </span>
  );
}

// On one line: each person's minutes on both sides of the diagram.
export function TripLine({ housing, limits, people }: TripsProps) {
  const times = tripTimes(housing);
  return (
    <div className="relative flex items-center text-sm">
      <Time person={people[0]}>{`${times[0]} min`}</Time>
      {/* The badges are half outside. */}
      <TripDiagram times={times} limits={limits} people={people} className="px-5" />
      <Time person={people[1]}>{`${times[1]} min`}</Time>
    </div>
  );
}

// The diagram, and the same thing in writing.
export function TripSummary({ housing, limits, people }: TripsProps) {
  const times = tripTimes(housing);
  return (
    <div className="relative flex flex-col gap-1">
      <div className="flex">
        <TripDiagram times={times} limits={limits} people={people} className="px-3" />
      </div>
      <p className="flex items-baseline justify-between gap-2">
        <Time person={people[0]}>{minutesLabel(times[0], housing)}</Time>
        <Verdict housing={housing} limits={limits} people={people} className="text-center text-balance" />
        <Time person={people[1]}>{minutesLabel(times[1], housing)}</Time>
      </p>
    </div>
  );
}
