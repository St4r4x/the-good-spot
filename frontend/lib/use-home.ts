import { aidPlace, aidsFor, type Aid } from "./aids";
import type { BuyerAnswers } from "./buyer";
import type { Home, HousingMarker } from "./housing";
import type { Market } from "./price-grid";
import { isRent, pricesAround, type AreaPrices } from "./prices";
import { useAnswer, type Answer } from "./use-answer";

const PRICES = {
  old: (home: Home) => pricesAround(home, "old"),
  new: (home: Home) => pricesAround(home, "new"),
};

export function usePrices(housing: HousingMarker, market: Market): Answer<AreaPrices> {
  return useAnswer(PRICES[market], housing);
}

const PLACES = {
  old: (home: Home) => aidPlace(home, false),
  new: (home: Home) => aidPlace(home, true),
};

// Null when none is for this housing: a rent, or outside of Île-de-France.
export function useAids(housing: HousingMarker, answers: BuyerAnswers | null): Answer<Aid[]> {
  const { isNew, details } = housing;
  const place = useAnswer(PLACES[isNew ? "new" : "old"], housing);
  if (isRent(details)) return null;
  if (!place || typeof place === "string") return place;
  return answers ? aidsFor(answers, { price: details.price, isNew }, place) : [];
}
