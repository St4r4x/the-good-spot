import * as turf from "@turf/turf";
import { describe, expect, it } from "vitest";
import type { Poi } from "./api";
import { filterBySport, shownPoiGroups, nearestPoi, poiBbox, poiLabel, poisInZone, sportLabel, sportLabels, sportsInZone } from "./pois";

const square = (cx: number, cy: number, half: number) =>
  turf.polygon([
    [
      [cx - half, cy - half],
      [cx - half, cy + half],
      [cx + half, cy + half],
      [cx + half, cy - half],
      [cx - half, cy - half],
    ],
  ]);

describe("poiBbox", () => {
  it("returns [minLon, minLat, maxLon, maxLat] for the zone", () => {
    expect(poiBbox(square(0, 0, 2))).toEqual([-2, -2, 2, 2]);
  });
});

describe("poisInZone", () => {
  const zone = square(0, 0, 1);
  const poi = (over: Partial<Poi>): Poi => ({
    lat: 0,
    lon: 0,
    name: "Test",
    group: "sport",
    ...over,
  });

  it("keeps only POIs inside the zone", () => {
    const inside = poi({ lat: 0, lon: 0 });
    const outside = poi({ lat: 10, lon: 10 });
    expect(poisInZone([inside, outside], zone)).toEqual([inside]);
  });
});

describe("shownPoiGroups", () => {
  it("shows the chosen filters at every zoom", () => {
    expect(shownPoiGroups(["health"], false)).toEqual(["health"]);
    expect(shownPoiGroups(["health"], true)).toEqual(["health"]);
  });

  it("without a filter, shows shops and parks once close to a neighbourhood", () => {
    expect(shownPoiGroups([], false)).toEqual([]);
    expect(shownPoiGroups([], true)).toEqual(["commerce", "parks"]);
  });

  it("returns the same array for the same answer, so nothing is fetched again", () => {
    expect(shownPoiGroups([], true)).toBe(shownPoiGroups([], true));
    expect(shownPoiGroups([], false)).toBe(shownPoiGroups([], false));
  });
});

describe("poiLabel", () => {
  it("returns the POI name when present", () => {
    expect(
      poiLabel({ lat: 0, lon: 0, name: "École Jules Ferry", group: "education" })
    ).toBe("École Jules Ferry");
  });

  it("falls back to the group's default label when name is absent", () => {
    expect(poiLabel({ lat: 0, lon: 0, name: null, group: "sport" })).toBe(
      "Lieu de sport"
    );
  });
});

describe("sportLabels", () => {
  const poi = (over: Partial<Poi>): Poi => ({
    lat: 0,
    lon: 0,
    name: null,
    group: "sport",
    sport: null,
    ...over,
  });

  it("returns a single label for a simple recognized tag", () => {
    expect(sportLabels(poi({ sport: "tennis" }))).toEqual(["Tennis"]);
  });

  it("splits a compound tag into all recognized labels, preserving order", () => {
    expect(sportLabels(poi({ sport: "soccer;basketball" }))).toEqual(["Foot", "Basket"]);
  });

  it("deduplicates repeated labels from a compound tag", () => {
    expect(sportLabels(poi({ sport: "soccer;soccer" }))).toEqual(["Foot"]);
  });

  it('includes "Autres sports" alongside recognized labels for a mixed compound tag', () => {
    expect(sportLabels(poi({ sport: "tennis;xyz" }))).toEqual(["Tennis", "Autres sports"]);
  });

  it('collapses an all-unrecognized compound tag to a single "Autres sports" entry', () => {
    expect(sportLabels(poi({ sport: "xyz;abc" }))).toEqual(["Autres sports"]);
  });

  it('returns ["Autres sports"] when the tag is absent', () => {
    expect(sportLabels(poi({ sport: null }))).toEqual(["Autres sports"]);
  });

  it('ignores a stray trailing semicolon instead of adding a phantom "Autres sports"', () => {
    expect(sportLabels(poi({ sport: "tennis;" }))).toEqual(["Tennis"]);
  });
});

describe("sportLabel", () => {
  const poi = (over: Partial<Poi>): Poi => ({
    lat: 0,
    lon: 0,
    name: null,
    group: "sport",
    sport: null,
    ...over,
  });

  it("translates a known OSM sport tag to a French label", () => {
    expect(sportLabel(poi({ sport: "tennis" }))).toBe("Tennis");
  });

  it('falls back to "Autres sports" for an unknown sport tag', () => {
    expect(sportLabel(poi({ sport: "cricket" }))).toBe("Autres sports");
  });

  it('falls back to "Autres sports" when the sport tag is absent', () => {
    expect(sportLabel(poi({ sport: null }))).toBe("Autres sports");
  });

  it("uses the group's default label for POIs outside the Sport group", () => {
    expect(sportLabel({ lat: 0, lon: 0, name: null, group: "education" })).toBe(
      "École"
    );
  });

  it("joins multiple recognized labels with a comma for a compound tag", () => {
    expect(sportLabel(poi({ sport: "soccer;basketball" }))).toBe("Foot, Basket");
  });
});

describe("sportsInZone", () => {
  const poi = (over: Partial<Poi>): Poi => ({
    lat: 0,
    lon: 0,
    name: null,
    group: "sport",
    ...over,
  });

  it('returns distinct sport labels sorted alphabetically, with "Autres sports" last', () => {
    const pois = [
      poi({ sport: "tennis" }),
      poi({ sport: "soccer" }),
      poi({ sport: null }),
      poi({ sport: "tennis" }),
    ];
    expect(sportsInZone(pois)).toEqual(["Foot", "Tennis", "Autres sports"]);
  });

  it("ignores POIs outside the Sport group", () => {
    const pois: Poi[] = [
      poi({ sport: "tennis" }),
      { lat: 0, lon: 0, name: null, group: "education" },
    ];
    expect(sportsInZone(pois)).toEqual(["Tennis"]);
  });

  it("lets a compound-tagged POI contribute to every matching chip", () => {
    const pois = [poi({ sport: "soccer;basketball" })];
    expect(sportsInZone(pois)).toEqual(["Basket", "Foot"]);
  });
});

describe("filterBySport", () => {
  const sportPoi = (over: Partial<Poi>): Poi => ({
    lat: 0,
    lon: 0,
    name: null,
    group: "sport",
    ...over,
  });
  const educationPoi: Poi = { lat: 0, lon: 0, name: null, group: "education" };

  it("returns all POIs unchanged when no sport is selected", () => {
    const pois = [sportPoi({ sport: "tennis" }), educationPoi];
    expect(filterBySport(pois, [])).toEqual(pois);
  });

  it("keeps only sport POIs matching a selected label, leaving other groups untouched", () => {
    const tennis = sportPoi({ sport: "tennis" });
    const soccer = sportPoi({ sport: "soccer" });
    expect(filterBySport([tennis, soccer, educationPoi], ["Tennis"])).toEqual([
      tennis,
      educationPoi,
    ]);
  });

  it("keeps a compound-tagged POI when any one of its sports is selected", () => {
    const compound = sportPoi({ sport: "soccer;basketball" });
    expect(filterBySport([compound, educationPoi], ["Basket"])).toEqual([
      compound,
      educationPoi,
    ]);
  });

  it('keeps a mixed recognized/unrecognized POI when "Autres sports" is selected', () => {
    const mixed = sportPoi({ sport: "tennis;xyz" });
    expect(filterBySport([mixed], ["Autres sports"])).toEqual([mixed]);
  });
});

describe("nearestPoi", () => {
  const poi = (over: Partial<Poi>): Poi => ({
    lat: 0,
    lon: 0,
    name: "Test",
    group: "education",
    ...over,
  });

  it("returns null when there is no POI of the given group", () => {
    expect(nearestPoi([0, 0], [poi({ group: "sport" })], "education")).toBeNull();
  });

  it("returns the nearest POI of the given group with its distance in meters", () => {
    // Point away from [0,0] with candidates offset on different axes (lon-only vs
    // lat-only) so a future [lon,lat]/[lat,lon] swap would change the result.
    const near = poi({ name: "École Proche", lat: 48.85, lon: 2.305 });
    const far = poi({ name: "École Loin", lat: 48.86, lon: 2.3 });
    const result = nearestPoi([2.3, 48.85], [far, near], "education");
    expect(result?.poi).toEqual(near);
    expect(result?.distanceMeters).toBeGreaterThan(0);
    expect(result?.distanceMeters).toBeLessThan(500);
  });

  it("ignores POIs from other groups", () => {
    const school = poi({ group: "education", lat: 0.01, lon: 0 });
    const gym = poi({ group: "sport", lat: 0.0001, lon: 0 });
    expect(nearestPoi([0, 0], [school, gym], "education")?.poi).toEqual(school);
  });
});
