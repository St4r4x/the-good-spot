import { beforeEach, describe, expect, it, vi } from "vitest";
import { loadPlacesFile } from "./places";
import { MARKETS, middleOfSquare, squareKey, squareOf } from "./price-grid";
import { comparePrice, neighboursOf, newPriceLabel, pricesAround } from "./prices";

vi.mock("./places", () => ({ loadPlacesFile: vi.fn() }));

const SQUARE = squareOf(48.85, 2.25);
const [LAT, LON] = middleOfSquare(SQUARE);
const HOME = { lat: LAT, lon: LON, resolvedAddress: "7 Rue du Lac, 92999 Ville-sur-Lac, France" };

let files: Record<string, unknown>;

beforeEach(() => {
  vi.clearAllMocks();
  files = {
    prices: { from: "2024-07", until: "2026-06", source: "" },
    "prices-92": {
      trends: [["Hauts-de-Seine", 1], ["Ville-sur-Lac", 3]],
      squares: { [squareKey(SQUARE)]: [1, 0, [900, 1000, 1100, 20], [800, 900, 1000, 12], 0, 0] },
    },
  };
  vi.mocked(loadPlacesFile).mockImplementation(async (name) => {
    if (!(name in files)) throw new Error(`${name}.json: HTTP 404`);
    return files[name] as never;
  });
});

describe("pricesAround", () => {
  it("gives the sales around an address, for a flat of its size", async () => {
    const area = (await pricesAround(HOME))!;
    expect(area).toMatchObject({ from: "2024-07", until: "2026-06", trend: ["Ville-sur-Lac", 3] });
    expect(neighboursOf(area, 50)).toEqual({ low: 8000, middle: 9000, high: 10000, meters: 150 });
    expect(neighboursOf(area, 44.9)?.middle).toBe(10000);
    expect(neighboursOf(area, 65)).toBeNull();
  });

  it("gives those of the new flats, in wider squares", async () => {
    const { side } = MARKETS.new;
    const square = squareOf(LAT, LON, side);
    const [lat, lon] = middleOfSquare(square, side);
    files["prices-new-92"] = {
      trends: [],
      squares: { [squareKey(square)]: [0, 0, 0, [1000, 1100, 1200, 140], 0, 0] },
    };
    const area = (await pricesAround({ ...HOME, lat, lon }, "new"))!;
    expect(area.trend).toBeNull();
    expect(neighboursOf(area, 50)).toEqual({ low: 10000, middle: 11000, high: 12000, meters: 1400 });
  });

  it("does not claim that the sales are nearer than they can be", async () => {
    const area = (await pricesAround({ ...HOME, lat: LAT + 0.0008 }))!;
    // 120 m from the middle of the square, which is 89 m away.
    expect(neighboursOf(area, 50)?.meters).toBe(250);
  });

  it("knows no price where nothing was sold", async () => {
    const area = (await pricesAround({ ...HOME, lat: 48.8 }))!;
    expect(area.trend).toBeNull();
    expect(neighboursOf(area, 50)).toBeNull();
  });

  it("is only for the addresses of the region", async () => {
    expect(await pricesAround({ ...HOME, resolvedAddress: "7 Rue du Lac, 69001 Lyon, France" })).toBeNull();
    expect(await pricesAround({ ...HOME, resolvedAddress: "92999 Ville-sur-Lac, France" })).toBeNull();
    expect(loadPlacesFile).not.toHaveBeenCalled();
  });
});

describe("comparePrice", () => {
  const neighbours = { low: 8000, middle: 9000, high: 10000, meters: 150 };
  const verdict = (price: number, surface = 50) => comparePrice(price, surface, neighbours);

  it("tells how far a price is from the others", () => {
    expect(verdict(500_000)).toMatchObject({ byMeter: 10000, label: "11\u00a0% au-dessus des ventes voisines" });
    expect(verdict(400_000)).toMatchObject({ byMeter: 8000, label: "11\u00a0% en dessous des ventes voisines" });
    expect(verdict(455_000)).toMatchObject({ byMeter: 9100, label: "Au prix des ventes voisines" });
  });

  it("says when they are new ones", () => {
    const { label } = comparePrice(500_000, 50, neighbours, "new");
    expect(label).toBe("11\u00a0% au-dessus des ventes neuves voisines");
  });

  it("places a price among the others, from 0 to 100, whatever it is", () => {
    expect(verdict(450_000).positions).toEqual({ low: 37.5, middle: 50, high: 62.5, home: 50 });
    const { low, middle, high, home } = verdict(2_000_000).positions;
    expect(home).toBeGreaterThan(85);
    expect(home).toBeLessThan(95);
    expect(low < middle && middle < high && high < home).toBe(true);
    expect(verdict(100_000).positions.home).toBeGreaterThan(5);
  });
});

describe("newPriceLabel", () => {
  it("compares new flats with old ones", () => {
    expect(newPriceLabel(6990, 5650)).toBe("Le neuf coûte ici 24\u00a0% de plus.");
    expect(newPriceLabel(5000, 5650)).toBe("Le neuf coûte ici 12\u00a0% de moins.");
    expect(newPriceLabel(5700, 5650)).toBe("Le neuf est ici au même prix.");
  });
});
