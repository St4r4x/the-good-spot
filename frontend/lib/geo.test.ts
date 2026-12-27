import * as turf from "@turf/turf";
import { describe, expect, it } from "vitest";
import { centreOf, computeDifference, computeIntersection, computeUnion, isPointInPolygon } from "./geo";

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

describe("computeIntersection", () => {
  it("returns the overlapping area when polygons overlap", () => {
    const a = square(0, 0, 1);
    const b = square(1, 0, 1);
    const result = computeIntersection(a, b);
    expect(result).not.toBeNull();
  });

  it("returns null when polygons do not overlap", () => {
    const a = square(0, 0, 1);
    const b = square(10, 10, 1);
    expect(computeIntersection(a, b)).toBeNull();
  });
});

describe("computeDifference", () => {
  it("keeps what is only in the first polygon", () => {
    const rest = computeDifference(square(0, 0, 1), square(1, 0, 1))!;
    expect(isPointInPolygon([-0.5, 0], rest)).toBe(true);
    expect(isPointInPolygon([0.5, 0], rest)).toBe(false);
  });

  it("returns null when nothing is left", () => {
    expect(computeDifference(square(0, 0, 1), square(0, 0, 2))).toBeNull();
  });
});

describe("computeUnion", () => {
  it("returns the same polygon when given a single polygon", () => {
    const a = square(0, 0, 1);
    expect(computeUnion([a])).toBe(a);
  });

  it("merges disjoint polygons into a multi-part union", () => {
    const a = square(0, 0, 1);
    const b = square(10, 10, 1);
    const union = computeUnion([a, b]);
    expect(union.geometry.type).toBe("MultiPolygon");
  });
});

describe("isPointInPolygon", () => {
  it("returns true for a point inside the polygon", () => {
    const a = square(0, 0, 1);
    expect(isPointInPolygon([0, 0], a)).toBe(true);
  });

  it("returns false for a point outside the polygon", () => {
    const a = square(0, 0, 1);
    expect(isPointInPolygon([10, 10], a)).toBe(false);
  });
});

describe("centreOf", () => {
  it("gives the middle of a zone", () => {
    const { lat, lon } = centreOf(square(2.2, 48.1, 0.2));
    expect(lat).toBeCloseTo(48.1);
    expect(lon).toBeCloseTo(2.2);
  });
});
