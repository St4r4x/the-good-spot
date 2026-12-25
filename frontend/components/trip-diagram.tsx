import { PersonBadge } from "@/components/person-badge";
import type { Person } from "@/lib/people";
import { tripPositions } from "@/lib/trip";
import { cn } from "@/lib/utils";
import { House } from "lucide-react";
import type { ReactNode } from "react";

type TripDiagramProps = {
  times: [number, number];
  limits: [number, number];
  people: [Person, Person];
};

// The house in the middle, each person's trip on their side and a mark where
// their maximum is.
function TripDiagram({ times, limits, people }: TripDiagramProps) {
  const positions = tripPositions(times, limits);
  return (
    <div aria-hidden className="flex h-6 px-3">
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

type TripSummaryProps = TripDiagramProps & {
  verdict: ReactNode;
  isInZone: boolean;
};

// The diagram, and the same thing in writing.
export function TripSummary({ verdict, isInZone, ...trip }: TripSummaryProps) {
  const time = (i: 0 | 1) => (
    <span className="text-base font-bold tabular-nums">
      <span className="sr-only">{trip.people[i].label} : </span>
      {trip.times[i]} min
    </span>
  );
  return (
    <div className="flex flex-col gap-1">
      <TripDiagram {...trip} />
      <p className="flex items-baseline justify-between gap-2 text-xs font-semibold">
        {time(0)}
        <span className={isInZone ? "text-primary" : "text-destructive"}>{verdict}</span>
        {time(1)}
      </p>
    </div>
  );
}
