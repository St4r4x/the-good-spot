import { describe, expect, it } from "vitest";
import type { Itinerary, Path, Ride } from "./itinerary";
import { decodePath, isUntraced, middleOf, tripLines } from "./trip-lines";

// The example of Google.
const PATH: Path = { points: "_p~iF~ps|U_ulLnnqC_mqNvxq`@", precision: 5 };
const POINTS = [
  [38.5, -120.2],
  [40.7, -120.95],
  [43.252, -126.453],
];
const metro = (path?: Path | null): Ride => ({
  kind: "metro",
  line: "13",
  color: "6ec4e8",
  text_color: "000000",
  direction: null,
  from: "Liège",
  to: "Champs-Élysées",
  minutes: 5,
  wait_minutes: 0,
  path,
});
const transit = (path?: Path | null): Itinerary => ({
  mode: "transit",
  legs: [{ kind: "walk", minutes: 2, to: "Liège", path }, metro(path)],
});

describe("decodePath", () => {
  it("reads the encoding of Google, whatever its precision", () => {
    expect(decodePath(PATH)).toEqual(POINTS);
    const [[lat, lon]] = decodePath({ ...PATH, precision: 7 });
    expect([lat, lon]).toEqual([0.385, -1.202]);
  });

  it("does not loop on a text that was cut", () => {
    expect(decodePath({ points: "_p~iF~ps|U_ulL", precision: 5 })).toEqual([[38.5, -120.2]]);
    expect(decodePath({ points: "", precision: 5 })).toEqual([]);
  });
});

describe("tripLines", () => {
  it("draws each step, on foot or with its line", () => {
    expect(tripLines(transit(PATH))).toEqual([
      { points: POINTS, onFoot: true },
      { points: POINTS, onFoot: false, ride: metro(PATH) },
    ]);
  });

  it("draws a trip without steps as a whole", () => {
    expect(tripLines({ mode: "walk", legs: [], path: PATH })).toEqual([{ points: POINTS, onFoot: true }]);
    expect(tripLines({ mode: "drive", legs: [], path: PATH })).toEqual([{ points: POINTS, onFoot: false }]);
  });

  it("draws nothing without an outline", () => {
    for (const trip of [null, transit(), transit(null), { mode: "bicycle", legs: [], path: null } as const]) {
      expect(tripLines(trip as Itinerary | null)).toEqual([]);
    }
  });
});

it("knows the trips saved before the outlines were", () => {
  expect(isUntraced(transit())).toBe(true);
  expect(isUntraced({ mode: "drive", legs: [] })).toBe(true);
  // Asked for, but there is none.
  expect(isUntraced(transit(null))).toBe(false);
  expect(isUntraced({ mode: "bicycle", legs: [], path: null })).toBe(false);
  expect(isUntraced(transit(PATH))).toBe(false);
});

it("puts the name of a line halfway", () => {
  const [lat, lon] = middleOf([
    [48, 2],
    [48.001, 2],
    [48.01, 2],
  ]);
  expect([lat, lon]).toEqual([expect.closeTo(48.005, 5), expect.closeTo(2, 5)]);
});
