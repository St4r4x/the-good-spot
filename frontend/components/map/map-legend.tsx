import { MAP_COLORS } from "@/lib/map-colors";
import type { Person } from "@/lib/people";

type MapLegendProps = {
  people: [Person, Person];
  limits: [number, number];
};

export function MapLegend({ people, limits }: MapLegendProps) {
  return (
    <p className="flex items-center gap-3 text-sm text-foreground">
      <svg
        role="img"
        aria-label="Bleu et jaune superposés donnent du vert"
        viewBox="0 0 46 28"
        className="h-6 w-10 shrink-0"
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
    </p>
  );
}
