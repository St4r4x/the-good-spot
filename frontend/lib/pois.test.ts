import * as turf from "@turf/turf";
import { describe, expect, it } from "vitest";
import type { Poi } from "./api";
import {
  distanceLabel,
  distinctPlaces,
  filterBySport,
  knownGroups,
  nearestLabel,
  nearestPlaces,
  poiLabel,
  poisInZone,
  searchArea,
  shownPoiGroups,
  sportLabel,
  sportLabels,
  sportsInZone,
  visibleGroups,
  type Outline,
} from "./pois";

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

describe("searchArea", () => {
  it("covers the zone and 2 km around it", () => {
    const [minLon, minLat, maxLon, maxLat] = searchArea(square(2.35, 48.85, 0.05));
    const meters = (a: number[], b: number[]) => turf.distance(a, b, { units: "meters" });
    expect(meters([2.3, 48.8], [2.3, minLat])).toBeCloseTo(2000, -1);
    expect(meters([2.4, 48.9], [2.4, maxLat])).toBeCloseTo(2000, -1);
    // Meridians get closer to the north: at least 2 km everywhere.
    expect(meters([2.3, 48.9], [minLon, 48.9])).toBeCloseTo(2000, -1);
    expect(meters([2.4, 48.8], [maxLon, 48.8])).toBeGreaterThan(1999);
  });
});

describe("visibleGroups", () => {
  const main = ["school", "parks", "market", "grocery", "padel", "sport"];

  it("offers the main types, then the others that are in use", () => {
    expect(visibleGroups([])).toEqual(main);
    expect(visibleGroups(["culture", "parks", "bakery"])).toEqual([...main, "bakery", "culture"]);
  });

  it("starts with those that were already in use, which do not move once touched", () => {
    const first = visibleGroups(["supermarket", "parks"], ["parks", "supermarket"]);
    expect(first.slice(0, 3)).toEqual(["supermarket", "parks", "school"]);
    expect(visibleGroups([], ["parks", "supermarket"])).toEqual(first);
  });
});

describe("knownGroups", () => {
  it("leaves out types that no longer exist", () => {
    expect(knownGroups(["education", "parks", "commerce", "health"])).toEqual(["parks", "health"]);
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

  it("looks at each island of the zone", () => {
    const islands = turf.multiPolygon([square(0, 0, 1), square(5, 5, 1)].map((s) => s.geometry.coordinates));
    const [first, second, between] = [poi({}), poi({ lat: 5, lon: 5 }), poi({ lat: 3, lon: 3 })];
    expect(poisInZone([first, between, second], islands)).toEqual([first, second]);
  });
});

describe("shownPoiGroups", () => {
  it("shows the chosen filters at every zoom", () => {
    expect(shownPoiGroups(["health"], false)).toEqual(["health"]);
    expect(shownPoiGroups(["health"], true)).toEqual(["health"]);
  });

  it("without a filter, shows shops and parks once close to a neighbourhood", () => {
    expect(shownPoiGroups([], false)).toEqual([]);
    expect(shownPoiGroups([], true)).toEqual([
      "market",
      "grocery",
      "supermarket",
      "bakery",
      "parks",
    ]);
  });

  it("returns the same array for the same answer, so nothing is fetched again", () => {
    expect(shownPoiGroups([], true)).toBe(shownPoiGroups([], true));
    expect(shownPoiGroups([], false)).toBe(shownPoiGroups([], false));
  });
});

describe("poiLabel", () => {
  it("returns the POI name when present", () => {
    expect(
      poiLabel({ lat: 0, lon: 0, name: "École Jules Ferry", group: "school" })
    ).toBe("École Jules Ferry");
  });

  it("falls back to the type of place, or to its sports", () => {
    expect(poiLabel({ lat: 0, lon: 0, name: null, group: "food_shop" })).toBe("Commerce de bouche");
    expect(poiLabel({ lat: 0, lon: 0, name: null, group: "sport", sport: "tennis" })).toBe("Tennis");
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

  it("uses the type of place for POIs outside the Sport group", () => {
    expect(sportLabel({ lat: 0, lon: 0, name: null, group: "school" })).toBe(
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
      { lat: 0, lon: 0, name: null, group: "school" },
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
  const school: Poi = { lat: 0, lon: 0, name: null, group: "school" };

  it("returns all POIs unchanged when no sport is selected", () => {
    const pois = [sportPoi({ sport: "tennis" }), school];
    expect(filterBySport(pois, [])).toEqual(pois);
  });

  it("keeps only sport POIs matching a selected label, leaving other groups untouched", () => {
    const tennis = sportPoi({ sport: "tennis" });
    const soccer = sportPoi({ sport: "soccer" });
    expect(filterBySport([tennis, soccer, school], ["Tennis"])).toEqual([
      tennis,
      school,
    ]);
  });

  it("keeps a compound-tagged POI when any one of its sports is selected", () => {
    const compound = sportPoi({ sport: "soccer;basketball" });
    expect(filterBySport([compound, school], ["Basket"])).toEqual([
      compound,
      school,
    ]);
  });

  it('keeps a mixed recognized/unrecognized POI when "Autres sports" is selected', () => {
    const mixed = sportPoi({ sport: "tennis;xyz" });
    expect(filterBySport([mixed], ["Autres sports"])).toEqual([mixed]);
  });
});

describe("distinctPlaces", () => {
  const poi = (over: Partial<Poi>): Poi => ({ lat: 1, lon: 2, name: "Centre", group: "sport", ...over });

  it("draws a place once, as the most precise of its types", () => {
    const pool = poi({ group: "pool" });
    const elsewhere = poi({ lat: 3 });
    expect(distinctPlaces([poi({}), pool, elsewhere])).toEqual([pool, elsewhere]);
    expect(distinctPlaces([pool, poi({})])).toEqual([pool]);
  });
});

describe("nearestPlaces", () => {
  const poi = (over: Partial<Poi>): Poi => ({ lat: 48.85, lon: 2.35, name: null, group: "school", ...over });
  const home: [number, number] = [2.35, 48.85];
  const outline: Outline = [[2.25, 48.8], [2.45, 48.8], [2.45, 48.9], [2.25, 48.9], [2.25, 48.8]];
  const within = { school: outline, parks: outline, padel: outline };

  it("finds the nearest place of each type, in the order asked", () => {
    const near = poi({ lon: 2.352, name: "Près" });
    const park = poi({ lat: 48.86, group: "parks" });
    const pois = [poi({ lon: 2.36 }), near, park, poi({ group: "market" })];
    const found = nearestPlaces(home, pois, ["parks", "school"], within);
    expect(found.map(({ group, poi }) => [group, poi])).toEqual([["parks", park], ["school", near]]);
    const exact = turf.distance(home, [2.352, 48.85], { units: "meters" });
    expect(found[1].meters).toBeCloseTo(exact, 0);
  });

  it("does not claim a place is the nearest when another one could be outside the outline", () => {
    const nearEdge: [number, number] = [2.28, 48.85];
    // The edge is at 2.2 km, this one at 3.7 km.
    const far = poi({ lon: 2.33, group: "padel" });
    expect(nearestPlaces(nearEdge, [far], ["padel"], within)).toEqual([
      { group: "padel", poi: null, meters: 2000 },
    ]);
    // Too close to the edge to say anything useful, or outside.
    expect(nearestPlaces([2.255, 48.85], [far], ["padel"], within)).toEqual([]);
    expect(nearestPlaces([2.5, 48.85], [far], ["padel"], within)).toEqual([]);
    // Some places are missing anywhere.
    expect(nearestPlaces(home, [far], ["padel"], { parks: outline })).toEqual([]);
  });
});

describe("distances", () => {
  it("rounds to what a map as the crow flies can tell", () => {
    expect([3, 204, 994, 996, 1840, 12_300].map(distanceLabel)).toEqual([
      "10 m", "200 m", "990 m", "1 km", "1,8 km", "12 km",
    ]);
  });

  it("says when there is none", () => {
    const poi: Poi = { lat: 0, lon: 0, name: null, group: "market" };
    expect(nearestLabel({ group: "market", poi, meters: 450 })).toBe("Marché à 450 m");
    expect(nearestLabel({ group: "padel", poi: null, meters: 5000 })).toBe("Padel à plus de 5 km");
  });
});
