import { PersonBadge } from "@/components/person-badge";
import type { TravelMode } from "@/lib/api";
import { formatHour } from "@/lib/itinerary";
import { shortAddress, type Person } from "@/lib/people";
import type { TravelSettings } from "@/lib/sync";

const MODE_NAMES: Record<TravelMode, string> = {
  transit: "transports",
  walk: "à pied",
  bicycle: "vélo",
  drive: "voiture",
};

type SearchSummaryProps = {
  people: [Person, Person];
  addresses: [string, string];
  settings: [TravelSettings, TravelSettings];
};

export function SearchSummary({ people, addresses, settings }: SearchSummaryProps) {
  return (
    <ul className="flex min-w-0 flex-col gap-1 text-sm md:gap-2">
      {([0, 1] as const).map((i) => (
        <li key={i} className="flex min-w-0 items-center gap-2">
          <PersonBadge person={people[i]} index={i} className="size-5 text-[11px] md:size-6 md:text-xs" />
          <span className="min-w-0">
            <span className="sr-only">{people[i].label} : </span>
            <span title={addresses[i]} className="block truncate font-semibold">
              {shortAddress(addresses[i])}
            </span>
            <span className="hidden truncate text-xs text-muted-foreground md:block">
              {settings[i].minutes} min max,{" "}
              {settings[i].modes.map((mode) => MODE_NAMES[mode]).join(" ou ")}
              {settings[i].modes.includes("transit") &&
                `, arrivée à ${formatHour(settings[i].arriveAt)}`}
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}
