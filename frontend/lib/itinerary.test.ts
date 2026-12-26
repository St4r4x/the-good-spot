import { describe, expect, it } from "vitest";
import { formatHour, lineColors, stepLabels, transfersLabel, type Itinerary, type Ride } from "./itinerary";

const ride = (over: Partial<Ride> = {}): Ride => ({
  kind: "metro",
  line: "13",
  color: "6ec4e8",
  text_color: "000000",
  direction: "Châtillon - Montrouge",
  from: "Liège",
  to: "Champs-Élysées",
  minutes: 5,
  wait_minutes: 0,
  ...over,
});

it("writes hours the French way", () => {
  expect(["09:00", "08:05", "00:30", "18:45"].map(formatHour)).toEqual([
    "9 h",
    "8 h 05",
    "0 h 30",
    "18 h 45",
  ]);
});

it("counts connections", () => {
  expect([0, 1, 2].map(transfersLabel)).toEqual(["Direct", "1 correspondance", "2 correspondances"]);
});

describe("lineColors", () => {
  it("uses the official colours", () => {
    expect(lineColors(ride())).toEqual({ backgroundColor: "#6ec4e8", color: "#000000" });
  });

  it("is neutral when they are missing or are not colours", () => {
    for (const color of [null, "red;display:none", "fff"]) {
      expect(lineColors(ride({ color }))).toBeUndefined();
    }
    expect(lineColors(ride({ text_color: null }))).toBeUndefined();
  });
});

describe("stepLabels", () => {
  const itinerary: Itinerary = {
    mode: "transit",
    legs: [
      { kind: "walk", minutes: 2, to: "Liège" },
      ride(),
      { kind: "walk", minutes: 3, to: "Champs-Élysées" },
      ride({ line: "1", to: "Saint-Paul" }),
      { kind: "walk", minutes: 4, to: "Pont Marie" },
      ride({ line: "7" }),
      { kind: "walk", minutes: 3, to: null },
    ],
  };

  it("tells a change in a station from a walk to another one", () => {
    expect(stepLabels(itinerary)).toEqual([
      "Marche jusqu'à Liège",
      "direction Châtillon - Montrouge",
      "Changement à pied",
      "direction Châtillon - Montrouge",
      "Marche jusqu'à Pont Marie",
      "direction Châtillon - Montrouge",
      "Marche jusqu'au travail",
    ]);
  });

  it("does without a direction when there is none", () => {
    expect(stepLabels({ mode: "transit", legs: [ride({ direction: null })] })).toEqual([""]);
  });
});
