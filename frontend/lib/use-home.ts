import { aidPlace, aidsFor, type Aid } from "./aids";
import type { BuyerAnswers } from "./buyer";
import { energyLabels, mostCommonLabel } from "./energy";
import { isRented, type Goal } from "./goal";
import { isTownOnly, type Home, type HousingMarker } from "./housing";
import type { Market } from "./price-grid";
import { pricesAround, type AreaPrices } from "./prices";
import { useAnswer, type Answer } from "./use-answer";

export const noAnswer = async () => null;

const PRICES = {
  old: (home: Home) => pricesAround(home, "old"),
  new: (home: Home) => pricesAround(home, "new"),
};

// Null too for those who rent, or when only the town is known.
export function usePrices(
  housing: HousingMarker,
  market: Market,
  goal: Goal | null = null
): Answer<AreaPrices> {
  return useAnswer(goal === "rent" || isTownOnly(housing) ? noAnswer : PRICES[market], housing);
}

// What is known of the energy where they would rent, in a few words.
export function useRentedEnergy(housing: HousingMarker, goal: Goal | null): string | null {
  const isAsked = goal === "rent" && housing.locationMeters === null;
  const labels = useAnswer(isAsked ? energyLabels : noAnswer, housing);
  return labels && typeof labels === "object" ? mostCommonLabel(labels) : null;
}

const PLACES = {
  old: (home: Home) => aidPlace(home, false),
  new: (home: Home) => aidPlace(home, true),
  newInTown: (home: Home) => aidPlace(home, true, true),
};

// Null when none is for this housing: a rent, or outside of Île-de-France.
export function useAids(
  housing: HousingMarker,
  answers: BuyerAnswers | null,
  goal: Goal | null = null
): Answer<Aid[]> {
  const { isNew, details } = housing;
  const kind = !isNew ? "old" : isTownOnly(housing) ? "newInTown" : "new";
  const place = useAnswer(goal === "rent" ? noAnswer : PLACES[kind], housing);
  if (isRented(details, goal)) return null;
  if (!place || typeof place === "string") return place;
  return answers ? aidsFor(answers, { price: details.price, isNew }, place) : [];
}
