import { beforeEach, describe, expect, it, vi } from "vitest";
import { isNearPlace, metersAt, pixelsFor, placeNear, zoomFor } from "./home-place";
import { nearestAddress, type NearestAddress } from "./nearest-address";

vi.mock("./nearest-address", () => ({ nearestAddress: vi.fn() }));

const ADDRESS = "7 Rue du Lac, 92999 Ville-sur-Lac, France";
const near = (over: Partial<NearestAddress> = {}): NearestAddress => ({
  address: ADDRESS,
  lat: 48.8501,
  lon: 2.2501,
  townCode: "92999",
  distance: 13,
  ...over,
});
const POINT = { lat: 48.85, lon: 2.25 };

beforeEach(() => void vi.mocked(nearestAddress).mockReset().mockResolvedValue(near()));

describe("placeNear", () => {
  it("is the nearest address, no more precise than what is known", async () => {
    expect(await placeNear(POINT, 200)).toEqual({
      address: ADDRESS,
      lat: 48.8501,
      lon: 2.2501,
      townCode: "92999",
      meters: 200,
    });
    vi.mocked(nearestAddress).mockResolvedValue(near({ distance: 81 }));
    expect((await placeNear(POINT, 30))?.meters).toBe(90);
  });

  it("is that address when it is just there", async () => {
    expect((await placeNear(POINT, 0))?.meters).toBeNull();
  });

  it("never says more than the database takes", async () => {
    vi.mocked(nearestAddress).mockResolvedValue(near({ distance: 1060 }));
    expect((await placeNear(POINT, 1000))?.meters).toBe(1000);
  });

  it("is null without an address near enough", async () => {
    for (const found of [null, near({ distance: 131 })]) {
      vi.mocked(nearestAddress).mockResolvedValue(found);
      expect(await placeNear(POINT, 30)).toBeNull();
    }
    // Never so far that it would be taken for the town alone.
    vi.mocked(nearestAddress).mockResolvedValue(near({ distance: 501 }));
    expect(await placeNear(POINT, 500)).toBeNull();
  });
});

it("knows when the server took the address for another one", () => {
  const place = { address: ADDRESS, ...POINT, townCode: "92999", meters: null };
  const found = (lat: number) => ({ lat, lon: 2.25, resolvedAddress: ADDRESS });
  expect(isNearPlace(found(48.8517), place)).toBe(true);
  expect(isNearPlace(found(48.8525), place)).toBe(false);
  expect(isNearPlace(found(48.8525), { ...place, meters: 100 })).toBe(true);
});

describe("the circle of the map", () => {
  it("is smaller in meters when closer, and never says more than a neighbourhood", () => {
    expect([18, 17, 16, 15, 14, 13, 10].map((zoom) => metersAt(48.85, zoom))).toEqual([
      30, 50, 90, 180, 360, 500, 500,
    ]);
  });

  it("fits what is known", () => {
    expect([20, 50, 100, 200, 300, 500, 5000].map((meters) => zoomFor(48.85, meters))).toEqual([
      18, 17, 16, 15, 14, 13, 12,
    ]);
    expect(pixelsFor(48.85, 15, 200)).toBeCloseTo(63.6, 0);
  });
});
