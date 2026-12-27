// Used by the tests only.
import type { BuyerAnswers } from "@/lib/buyer";
import type { HousingMarker } from "@/lib/housing";
import { NO_DETAILS, type HousingDetails } from "@/lib/housing-details";
import type { Itinerary } from "@/lib/itinerary";

export const WALK: Itinerary = { mode: "walk", legs: [], path: null };

export const housing = (
  id = "a",
  details: Partial<HousingDetails> = {},
  over: Partial<HousingMarker> = {}
): HousingMarker => ({
  id,
  lat: 48.8,
  lon: 2.25,
  inZone: true,
  resolvedAddress: `7 Rue du Lac ${id}, 92999 Ville-sur-Lac, France`,
  timeToWork1Minutes: 10,
  timeToWork2Minutes: 20,
  itineraries: [WALK, WALK],
  details: { ...NO_DETAILS, ...details },
  isNew: false,
  locationMeters: null,
  placeTrips: {},
  ...over,
});

export const COUPLE: BuyerAnswers = {
  people: 2,
  isSingleBorrower: false,
  lastOwned: "over_10_years",
  isExempt: false,
  income: 55_000,
  savings: 40_000,
  isPrivateEmployee: true,
  isSocialTenant: false,
};

// Numbers are written with narrow spaces.
export const textOf = (element: Element | null) =>
  element!.textContent!.replace(/[\u00a0\u202f]/g, " ");
