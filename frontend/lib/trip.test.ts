import { describe, expect, it } from "vitest";
import type { HousingMarker } from "./housing";
import { NO_DETAILS } from "./housing-details";
import { peopleOf } from "./people";
import { byBalance, tripPositions, tripVerdict } from "./trip";

const housing = (t1: number, t2: number, inZone = false, timesOutdated = false): HousingMarker => ({
  lat: 1,
  lon: 2,
  inZone,
  resolvedAddress: "x",
  timeToWork1Minutes: t1,
  timeToWork2Minutes: t2,
  timesOutdated,
  details: NO_DETAILS,
});
const people = peopleOf({ name1: "Léa" });

describe("tripVerdict", () => {
  it.each([
    [housing(18, 16, true), "Dans la zone"],
    [housing(34, 20), "4 min de trop pour Léa"],
    [housing(20, 31), "1 min de trop pour le lieu 2"],
    [housing(40, 40), "Trop loin pour vous deux"],
    // Routing and zones do not always agree.
    [housing(20, 25), "Hors zone"],
    [housing(40, 20, false, true), "Hors zone"],
  ])("explains %#", (h, expected) => {
    expect(tripVerdict(h, [30, 30], people)).toBe(expected);
  });
});

describe("tripPositions", () => {
  it("puts a trip on its limit when it takes exactly that long", () => {
    const { trips, limits } = tripPositions([30, 15], [30, 45]);
    expect(trips[0]).toBe(limits[0]);
    expect(trips[1]).toBeLessThan(limits[1]);
  });

  it("keeps very long trips inside the diagram and past their limit", () => {
    const { trips, limits } = tripPositions([300, 0], [30, 30]);
    expect(trips[0]).toBe(1);
    expect(limits[0]).toBeLessThan(1);
    expect(trips[1]).toBeGreaterThan(0);
  });
});

it("sorts by zone, then by balance, with outdated times last", () => {
  const items = [housing(10, 10, true, true), housing(20, 21), housing(9, 24, true), housing(18, 16, true)];
  expect(byBalance(items)).toEqual([3, 2, 1, 0]);
});
