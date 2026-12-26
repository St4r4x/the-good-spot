import { readFileSync } from "node:fs";
import * as turf from "@turf/turf";
import { describe, expect, it } from "vitest";
import { linesByMode, namedStations, stationsInZone, textColorOn, type Transit } from "./transit";

const transit: Transit = JSON.parse(readFileSync("public/transit-idf.json", "utf8"));
const station = (name: string) => transit.stations.find((s) => s.name === name)!;

describe("the generated file", () => {
  it("holds every line with a usable colour and at least one station", () => {
    const served = new Set(transit.stations.flatMap((s) => s.lines));
    expect(transit.lines.length).toBeGreaterThanOrEqual(47);
    transit.lines.forEach((line, i) => {
      expect(line.color).toMatch(/^#[0-9a-f]{6}$/);
      expect(line.paths.length).toBeGreaterThan(0);
      expect(served.has(i), line.name).toBe(true);
    });
  });

  it("places Châtelet in Paris", () => {
    expect(station("Châtelet").lat).toBeCloseTo(48.859, 2);
    expect(station("Châtelet").lon).toBeCloseTo(2.347, 2);
  });
});

describe("stationsInZone", () => {
  it("keeps the stations of the shared zone only", () => {
    const around = turf.circle([2.347, 48.859], 0.5, { units: "kilometers" });
    const names = stationsInZone(transit.stations, around as never).map((s) => s.name);
    expect(names).toContain("Châtelet");
    expect(names).not.toContain("Nation");
  });

  it("keeps none without a shared zone", () => {
    expect(stationsInZone(transit.stations, null)).toEqual([]);
  });
});

describe("linesByMode", () => {
  it("groups the lines of a station, in order", () => {
    const groups = linesByMode(station("Gare Saint-Lazare"), transit.lines).map((g) => [
      g.label,
      g.lines.map((l) => l.name),
    ]);
    expect(groups).toEqual([
      ["Métro", ["3", "12", "13", "14"]],
      ["Train", ["J", "L"]],
    ]);
  });
});

describe("textColorOn", () => {
  it("stays readable on every line colour", () => {
    expect(textColorOn("#ffcc30")).toBe("#14231c");
    expect(textColorOn("#00643c")).toBe("#ffffff");
  });
});

describe("namedStations", () => {
  const at = (name: string, x: number, y: number, lines: number) => ({
    name,
    x,
    y,
    lines: Array.from({ length: lines }, (_, i) => i),
  });
  const toPoint = (s: { x: number; y: number }) => ({ x: s.x, y: s.y });
  const names = (stations: ReturnType<typeof at>[], zoom: number) =>
    namedStations(stations, toPoint, zoom).map((s) => s.name);

  it("names nothing on the overview, then hubs, then every station", () => {
    const stations = [at("Hub", 0, 0, 5), at("Small", 300, 0, 1)];
    expect(names(stations, 12)).toEqual([]);
    expect(names(stations, 13)).toEqual(["Hub"]);
    expect(names(stations, 14)).toEqual(["Hub", "Small"]);
  });

  it("drops a name that would cover another, the busier station first", () => {
    const stations = [at("Blanche", 40, 4, 1), at("Place de Clichy", 0, 0, 2), at("Rome", 0, 60, 1)];
    expect(names(stations, 14)).toEqual(["Place de Clichy", "Rome"]);
  });
});
