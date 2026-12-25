import * as turf from "@turf/turf";
import { describe, expect, it } from "vitest";
import type { HousingResult } from "./api";
import {
  buildHousingMarker,
  housingOrder,
  refreshHousing,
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
  ...over,
});

describe("buildHousingMarker", () => {
  it("flags inZone from the intersection polygon", () => {
    expect(buildHousingMarker(result({}), zone).inZone).toBe(true);
    expect(buildHousingMarker(result({ lat: 10, lon: 10 }), zone).inZone).toBe(false);
  });

  it("is out of zone when there is no intersection", () => {
    expect(buildHousingMarker(result({}), null).inZone).toBe(false);
  });
});

describe("refreshHousing", () => {
  it("recomputes inZone against the new zone and keeps every item", () => {
    const inside = { ...buildHousingMarker(result({}), null), id: "a" };
    const outside = { ...buildHousingMarker(result({ lat: 10, lon: 10 }), null), id: "b" };
    const refreshed = refreshHousing([inside, outside], zone, false);
    expect(refreshed.map((h) => [h.id, h.inZone])).toEqual([
      ["a", true],
      ["b", false],
    ]);
  });

  it("keeps the housing's details", () => {
    const details = { ...NO_DETAILS, notes: "Lumineux" };
    const h = { ...buildHousingMarker(result({}), null), details };
    expect(refreshHousing([h], zone, true)[0].details).toEqual(details);
  });

  it("flags times as outdated when the workplaces or modes changed", () => {
    const h = buildHousingMarker(result({}), zone);
    expect(refreshHousing([h], zone, true)[0].timesOutdated).toBe(true);
  });

  it("does not clear an existing outdated flag when only the duration changed", () => {
    const h = { ...buildHousingMarker(result({}), zone), timesOutdated: true };
    expect(refreshHousing([h], zone, false)[0].timesOutdated).toBe(true);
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
      null
    ),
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
