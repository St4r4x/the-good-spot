import { describe, expect, it } from "vitest";
import { peopleOf } from "./people";
import { pointVerdict, tripPositions, tripVerdict, type HomeTrips } from "./trip";

const housing = (t1: number, t2: number, inZone = false, timesOutdated = false): HomeTrips => ({
  inZone,
  timeToWork1Minutes: t1,
  timeToWork2Minutes: t2,
  timesOutdated,
});
const people = peopleOf({ name1: "Léa" });

describe("tripVerdict", () => {
  it.each([
    [housing(18, 16, true), "Dans la zone"],
    [housing(34, 20), "4 min de trop pour Léa"],
    [housing(20, 31), "1 min de trop pour le lieu 2"],
    [housing(40, 40), "Trop loin pour vous deux"],
    // Without any shared zone.
    [housing(20, 25), "Hors zone"],
    [housing(40, 20, false, true), "Hors zone"],
  ])("explains %#", (h, expected) => {
    expect(tripVerdict(h, [30, 30], people)).toBe(expected);
  });
});

describe("pointVerdict", () => {
  it.each([
    [[true, true], "Assez près pour vous deux"],
    [[true, false], "Assez près pour Léa, trop loin pour le lieu 2"],
    [[false, true], "Assez près pour le lieu 2, trop loin pour Léa"],
    [[false, false], "Trop loin pour vous deux"],
  ] as [[boolean, boolean], string][])("explains %s", (inside, expected) => {
    expect(pointVerdict(inside, people)).toBe(expected);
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
