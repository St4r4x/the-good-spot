import { PersonBadge } from "@/components/person-badge";
import { homeTitle } from "@/lib/address";
import type { TravelMode } from "@/lib/api";
import { formatHour } from "@/lib/itinerary";
import type { Person } from "@/lib/people";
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
    <ul className="flex flex-col gap-2.5 text-sm">
      {([0, 1] as const).map((i) => (
        <li key={i} className="flex items-start gap-2.5">
          <PersonBadge person={people[i]} index={i} className="mt-0.5 size-7 text-sm" />
          <span className="min-w-0">
            <span className="sr-only">{people[i].label} : </span>
            <span title={addresses[i]} className="block font-semibold">
              {homeTitle(addresses[i])}
            </span>
            <span className="block text-muted-foreground">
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
