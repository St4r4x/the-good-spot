import { MAP_COLORS } from "@/lib/map-colors";
import type { Person } from "@/lib/people";
import { ViewLink } from "@/components/view-link";
import { ChevronRight } from "lucide-react";

type MapLegendProps = {
  people: [Person, Person];
  limits: [number, number];
};

// What the green is, in a few words.
export function ZoneLegend({ people, limits }: MapLegendProps) {
  return (
    <>
      <svg
        role="img"
        aria-label="Bleu et jaune superposés donnent du vert"
        viewBox="0 0 46 28"
        className="h-5 w-8 shrink-0"
      >
        <circle cx="15" cy="14" r="13" fill={MAP_COLORS.zone1} />
        <circle cx="31" cy="14" r="13" fill={MAP_COLORS.zone2} />
        <path
          d="M23 3.8a13 13 0 0 1 0 20.4a13 13 0 0 1 0-20.4z"
          fill={MAP_COLORS.intersection}
          stroke={MAP_COLORS.intersectionOutline}
          strokeWidth="1.5"
        />
      </svg>
      <span>
        <strong className="font-bold">Vert</strong> :{" "}
        {limits[0] === limits[1]
          ? `à ${limits[0]} min max pour vous deux`
          : `à ${limits[0]} min max pour ${people[0].inSentence}, ${limits[1]} min pour ${people[1].inSentence}`}
      </span>
    </>
  );
}

// Where these durations are set is one tap away.
export function MapLegend(props: MapLegendProps) {
  return (
    <ViewLink
      to={{ space: "project" }}
      className="flex min-h-11 items-center gap-2.5 rounded-lg bg-card py-1.5 pr-2 pl-3 text-sm text-foreground shadow-floating focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      <ZoneLegend {...props} />
      <ChevronRight aria-hidden className="size-4.5 shrink-0 text-muted-foreground" />
    </ViewLink>
  );
}
