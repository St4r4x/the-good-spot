import * as turf from "@turf/turf";
import { describe, expect, it } from "vitest";
import type { HousingResult } from "./api";
import {
  buildHousingMarker,
  housingOrder,
  refreshHousing,
  splitHome,
  type HousingMarker,
} from "./housing";
import { NO_DETAILS } from "./housing-details";

const zone = turf.polygon([
  [
    [-1, -1],
    [-1, 1],
    [1, 1],
    [1, -1],
    [-1, -1],
  ],
]);

const result = (over: Partial<HousingResult>): HousingResult => ({
  resolved_address: "1 rue Test",
  lat: 0,
  lon: 0,
  time_to_work1_minutes: 20,
  time_to_work2_minutes: 30,
  trip_to_work1: null,
  trip_to_work2: null,
  ...over,
});

const LIMITS: [number, number] = [30, 30];

describe("splitHome", () => {
  it("says when the address is only the nearest one", () => {
    const home = { resolvedAddress: "7 Rue du Lac, 92999 Ville-sur-Lac, France", locationMeters: null };
    expect(splitHome(home)).toEqual({ street: "7 Rue du Lac", town: "Ville-sur-Lac" });
    expect(splitHome({ ...home, locationMeters: 50 }).street).toBe("Près du 7 Rue du Lac");
    // The server may only find the street.
    const street = { resolvedAddress: "Rue du Lac, 92999 Ville-sur-Lac, France", locationMeters: 50 };
    expect(splitHome(street).street).toBe("Rue du Lac");
  });

  it("only gives the town when nothing more is known", () => {
    const resolvedAddress = "7 Rue du Lac, 92999 Ville-sur-Lac, France";
    expect(splitHome({ resolvedAddress, locationMeters: 500 }).street).toBe("Près du 7 Rue du Lac");
    expect(splitHome({ resolvedAddress, locationMeters: 1000 })).toEqual({
      street: "Centre de Ville-sur-Lac",
      town: null,
    });
  });
});

describe("buildHousingMarker", () => {
  it("is in the zone when both trips are within their limit, whatever the outline says", () => {
    expect(buildHousingMarker(result({}), zone, LIMITS).inZone).toBe(true);
    // The outline is a few minutes off, a trip is not.
    expect(buildHousingMarker(result({ lat: 10, lon: 10 }), zone, LIMITS).inZone).toBe(true);
    expect(buildHousingMarker(result({}), zone, [30, 29]).inZone).toBe(false);
    expect(buildHousingMarker(result({}), zone, [19, 30]).inZone).toBe(false);
  });

  it("is out of zone when there is no intersection", () => {
    expect(buildHousingMarker(result({}), null, LIMITS).inZone).toBe(false);
  });

  it("keeps how to get to each workplace", () => {
    const drive = { mode: "drive" as const, legs: [] };
    const marker = buildHousingMarker(result({ trip_to_work2: drive }), zone, LIMITS);
    expect(marker.itineraries).toEqual([null, drive]);
  });
});

describe("refreshHousing", () => {
  const marker = (over: Partial<HousingResult> = {}): HousingMarker => ({
    ...buildHousingMarker(result(over), zone, LIMITS),
    id: "h",
  });

  it("compares the trips with the new limits and keeps every item", () => {
    const list = [
      { ...marker(), id: "a" },
      { ...marker({ time_to_work2_minutes: 40 }), id: "b" },
    ];
    const verdicts = (limits: [number, number]) =>
      refreshHousing(list, zone, limits, false).map((h) => [h.id, h.inZone]);
    expect(verdicts([30, 30])).toEqual([["a", true], ["b", false]]);
    expect(verdicts([30, 45])).toEqual([["a", true], ["b", true]]);
    expect(verdicts([10, 45])).toEqual([["a", false], ["b", false]]);
  });

  it("relies on the outline once the trips are outdated", () => {
    const refreshed = refreshHousing([marker(), marker({ lat: 10, lon: 10 })], zone, LIMITS, true);
    expect(refreshed.map((h) => h.inZone)).toEqual([true, false]);
  });

  it("keeps the housing's details", () => {
    const details = { ...NO_DETAILS, notes: "Lumineux" };
    expect(refreshHousing([{ ...marker(), details }], zone, LIMITS, true)[0].details).toEqual(details);
  });

  it("flags times as outdated when the workplaces or modes changed", () => {
    expect(refreshHousing([marker()], zone, LIMITS, true)[0].timesOutdated).toBe(true);
  });

  it("does not clear an existing outdated flag when only the duration changed", () => {
    const h = { ...marker(), timesOutdated: true };
    expect(refreshHousing([h], zone, LIMITS, false)[0].timesOutdated).toBe(true);
  });
});

describe("housingOrder", () => {
  const housing = (
    name: string,
    times: [number, number],
    details: Partial<HousingMarker["details"]> = {},
    timesOutdated = false
  ): HousingMarker => ({
    ...buildHousingMarker(
      result({
        resolved_address: name,
        time_to_work1_minutes: times[0],
        time_to_work2_minutes: times[1],
      }),
      null,
      LIMITS
    ),
    id: name,
    details: { ...NO_DETAILS, ...details },
    timesOutdated,
  });
  const names = (list: HousingMarker[], sort: Parameters<typeof housingOrder>[1]) =>
    housingOrder(list, sort).map((i) => list[i].resolvedAddress);

  const uneven = housing("uneven", [5, 35], { price: 900 });
  const even = housing("even", [25, 25], { price: 1200 });
  const short = housing("short", [10, 15]);

  it("keeps the order of addition by default", () => {
    const rejected = housing("rejected", [1, 1], { status: "rejected" });
    expect(names([rejected, even, short], "added")).toEqual(["rejected", "even", "short"]);
  });

  it("sorts by total time, by gap and by price", () => {
    const list = [even, uneven, short];
    expect(names(list, "total")).toEqual(["short", "uneven", "even"]);
    expect(names(list, "gap")).toEqual(["even", "short", "uneven"]);
    expect(names(list, "price")).toEqual(["uneven", "even", "short"]);
  });

  it("breaks a tie on the gap with the total, and the other way round", () => {
    const farEven = housing("farEven", [40, 40]);
    expect(names([farEven, even], "gap")).toEqual(["even", "farEven"]);
    const sameTotal = housing("sameTotal", [10, 40]);
    expect(names([sameTotal, even], "total")).toEqual(["even", "sameTotal"]);
  });

  it("puts unknown values after known ones, and rejected housings last", () => {
    const outdated = housing("outdated", [1, 1], { price: 100 }, true);
    const rejected = housing("rejected", [2, 2], { status: "rejected", price: 50 });
    const list = [rejected, outdated, even, short];
    expect(names(list, "total")).toEqual(["short", "even", "outdated", "rejected"]);
    expect(names(list, "gap")).toEqual(["even", "short", "outdated", "rejected"]);
    // Outdated times say nothing about the price.
    expect(names(list, "price")).toEqual(["outdated", "even", "short", "rejected"]);
  });

  it("sorts rejected housings too, whatever their order of addition", () => {
    const priced = housing("priced", [1, 1], { status: "rejected", price: 50 });
    const unpriced = housing("unpriced", [1, 1], { status: "rejected" });
    expect(names([unpriced, priced], "price")).toEqual(["priced", "unpriced"]);
    expect(names([priced, unpriced], "price")).toEqual(["priced", "unpriced"]);
  });

  it("does not change the list it is given", () => {
    const list = [even, short];
    housingOrder(list, "total");
    expect(list).toEqual([even, short]);
  });
});
