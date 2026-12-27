import { splitHome, type HousingMarker } from "./housing";
import { homeSummary, priceText } from "./housing-details";
import type { Person } from "./people";
import { minutesLabel, tripTimes } from "./trip";

export type Shared = { text: string; url?: string };

// What is worth saying of a housing to someone else. Never the notes.
export function housingToShare(
  housing: HousingMarker,
  people: [Person, Person],
  isForRent: boolean
): Shared {
  const { details, isNew, timesOutdated } = housing;
  const { street, town } = splitHome(housing);
  const trips = tripTimes(housing).map((minutes, i) => `${people[i].label} : ${minutesLabel(minutes, housing)}`);
  const lines = [
    [street, town].filter(Boolean).join(", "),
    [priceText(details, isForRent), homeSummary(details, isNew)].filter(Boolean).join(" · "),
    !timesOutdated && trips.join(", "),
  ];
  return {
    text: lines.filter(Boolean).join("\n"),
    ...(details.listingUrl && { url: details.listingUrl }),
  };
}

// With what the phone or the computer offers, otherwise by copying it.
export async function share(shared: Shared): Promise<"shared" | "copied" | "failed"> {
  if (navigator.share) {
    try {
      await navigator.share(shared);
      return "shared";
    } catch (err) {
      // They closed it.
      if (err instanceof DOMException && err.name === "AbortError") return "shared";
    }
  }
  try {
    await navigator.clipboard.writeText([shared.text, shared.url].filter(Boolean).join("\n"));
    return "copied";
  } catch {
    return "failed";
  }
}
