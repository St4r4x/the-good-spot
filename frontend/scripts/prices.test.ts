import { gzipSync } from "node:zlib";
import { describe, expect, it, vi } from "vitest";
import { MARKETS, SIZES, squareKey, squareOf } from "../lib/price-grid";
import { priceFiles, pricesOf, PRICE_FILES, salesOf, spellTowns } from "./prices.mjs";

const COLUMNS =
  "id_mutation,date_mutation,nature_mutation,valeur_fonciere,adresse_numero,adresse_nom_voie,code_commune,nom_commune,id_parcelle,lot1_numero,lot1_surface_carrez,lot2_surface_carrez,type_local,surface_reelle_bati,longitude,latitude".split(",");
const FLAT = {
  id_mutation: "1",
  date_mutation: "2026-03-10",
  nature_mutation: "Vente",
  valeur_fonciere: "400000.00",
  adresse_numero: "7",
  adresse_nom_voie: "RUE DU LAC",
  code_commune: "92999",
  nom_commune: "Ville-sur-Lac",
  id_parcelle: "P1",
  lot1_numero: "12",
  type_local: "Appartement",
  surface_reelle_bati: "50",
  longitude: "2.25",
  latitude: "48.85",
};
const lines = (...rows: Record<string, string>[]) => [
  COLUMNS.join(","),
  ...rows.map((row) => COLUMNS.map((name) => row[name] ?? "").join(",")),
];

describe("salesOf", () => {
  it("gives the price by m² of a flat sold alone, with its cellar", async () => {
    const cellar = { ...FLAT, type_local: "Dépendance", lot1_numero: "40", surface_reelle_bati: "0" };
    expect(await salesOf(lines(FLAT, cellar, FLAT))).toEqual([
      { month: "2026-03", price: 8000, surface: 50, lat: 48.85, lon: 2.25, code: "92999", town: "Ville-sur-Lac", isNew: false },
    ]);
  });

  it("prefers the surface measured for the sale, unless it is for something else", async () => {
    const measured = { ...FLAT, lot1_surface_carrez: "40.00" };
    const other = { ...FLAT, id_mutation: "2", lot1_surface_carrez: "9.00" };
    const sales = await salesOf(lines(measured, other));
    expect(sales.map(({ price, surface }) => [price, surface])).toEqual([
      [10000, 40],
      [8000, 50],
    ]);
  });

  it("leaves out what does not tell the price of one flat", async () => {
    const without = (id: string, over: object) => ({ ...FLAT, id_mutation: id, ...over });
    const sales = await salesOf(
      lines(
        without("house", { type_local: "Maison" }),
        without("two", {}),
        without("two", { lot1_numero: "13" }),
        without("shop", {}),
        without("shop", { type_local: "Local industriel. commercial ou assimilé" }),
        without("auction", { nature_mutation: "Adjudication" }),
        without("nowhere", { latitude: "" }),
        without("gift", { valeur_fonciere: "1.00" }),
        without("elsewhere", { code_commune: "69123" })
      )
    );
    expect(sales).toEqual([]);
  });

  it("tells the new flats, sold before they are built", async () => {
    const row = { ...FLAT, nature_mutation: "Vente en l'état futur d'achèvement" };
    expect((await salesOf(lines(row)))[0]).toMatchObject({ price: 8000, isNew: true });
  });

  it("reads a street with a comma in its name", async () => {
    const row = { ...FLAT, adresse_nom_voie: '"RUE DU LAC, BAT ""A"""' };
    expect((await salesOf(lines(row)))[0]).toMatchObject({ lat: 48.85, town: "Ville-sur-Lac" });
  });
});

const sale = (over: object = {}) => ({
  month: "2026-03",
  price: 8000,
  surface: 50,
  lat: 48.85,
  lon: 2.25,
  code: "92999",
  town: "Ville-sur-Lac",
  isNew: false,
  ...over,
});
const many = (count: number, over: (i: number) => object) =>
  Array.from({ length: count }, (_, i) => sale(over(i)));
const at = (files: ReturnType<typeof pricesOf>, lat = 48.85, lon = 2.25) =>
  files["prices-92"].squares[squareKey(squareOf(lat, lon))];
const newAt = (files: ReturnType<typeof pricesOf>, lat = 48.85) =>
  files["prices-new-92"].squares[squareKey(squareOf(lat, 2.25, MARKETS.new.side))];
const MIDDLE_SIZE = 1 + SIZES.findIndex(({ below }) => 50 < below);

describe("pricesOf", () => {
  it("sums up the 30 nearest sales of a similar size", () => {
    const files = pricesOf([
      ...many(30, (i) => ({ price: 8000 + i * 100 })),
      // Further, much bigger, or too old.
      ...many(30, () => ({ price: 20000, lat: 48.853 })),
      ...many(30, () => ({ price: 20000, surface: 200 })),
      ...many(30, () => ({ price: 20000, month: "2024-06" })),
      sale({ month: "2026-06", lat: 48.7 }),
    ]);
    expect(files.prices).toMatchObject({ from: "2024-07", until: "2026-06" });
    const [low, middle, high, meters] = at(files)[MIDDLE_SIZE] as number[];
    expect([low, middle, high]).toEqual([873, 945, 1018]);
    // The sales are at less than half a diagonal of the middle of the square.
    expect(meters).toBeLessThanOrEqual(15);
    expect(at(files)[5]).toEqual([2000, 2000, 2000, expect.any(Number)]);
    expect(at(files)[1]).toBe(0);
  });

  it("says nothing with too few sales within 1 km", () => {
    const files = pricesOf([...many(29, () => ({})), ...many(30, () => ({ lat: 48.87 }))]);
    expect(at(files)).toBeUndefined();
    expect(at(files, 48.87)[MIDDLE_SIZE]).toBeTruthy();
  });

  it("also covers the squares around the sales", () => {
    const files = pricesOf(many(30, () => ({})));
    expect(at(files, 48.8518)[MIDDLE_SIZE]).toBeTruthy();
    expect(at(files, 48.86)).toBeUndefined();
  });

  it("keeps the new flats apart, and looks further for them", () => {
    const files = pricesOf([
      ...many(30, () => ({ month: "2026-06" })),
      ...many(30, () => ({ price: 10000, isNew: true, lat: 48.85 + 0.02 })),
    ]);
    expect(at(files)[MIDDLE_SIZE].slice(0, 3)).toEqual([800, 800, 800]);
    // 2.2 km away, where only old ones are sold.
    expect(newAt(files)[MIDDLE_SIZE].slice(0, 3)).toEqual([1000, 1000, 1000]);
    expect(newAt(files)[MIDDLE_SIZE][3]).toBeGreaterThan(190);
    expect(files["prices-new-92"].trends).toEqual([]);
    expect(at(files, 48.87)).toBeUndefined();

    const far = pricesOf([...many(30, () => ({})), ...many(30, () => ({ isNew: true, lat: 48.88 }))]);
    expect(newAt(far)).toBeUndefined();
  });

  it("gives the change in a year of the town, or of the department when too few are sold", () => {
    const year = (count: number, before: number, after: number, over: object = {}) => [
      ...many(count, () => ({ month: "2025-02", price: before, ...over })),
      ...many(count, () => ({ month: "2026-06", price: after, ...over })),
    ];
    const village = { lat: 48.9, code: "92998", town: "Village" };
    const files = pricesOf([...year(500, 8000, 8240), ...year(40, 5000, 6000, village)]);
    const trendAt = (lat: number) => files["prices-92"].trends[at(files, lat)[0]];
    expect(trendAt(48.85)).toEqual(["Ville-sur-Lac", 3]);
    expect(trendAt(48.9)).toEqual(["Hauts-de-Seine", 3]);
    // The new ones do not count: more or less of them are sold from a year to the next.
    const withNew = pricesOf([...year(500, 8000, 8240), ...year(500, 9000, 20000, { isNew: true })]);
    expect(withNew["prices-92"].trends).toEqual([["Ville-sur-Lac", 3]]);
  });

  it("names the arrondissements as people do", () => {
    const sold = (code: string, town: string, lat: number) =>
      ["2025-02", "2026-06"].flatMap((month) => many(500, () => ({ month, code, town, lat })));
    const files = pricesOf([...sold("75101", "Paris 01", 48.86), ...sold("75109", "Paris 09", 48.88)]);
    expect(files["prices-75"].trends).toEqual([["Paris 1er", 0], ["Paris 9e", 0]]);
  });

  it("does not hold any sale", () => {
    const text = JSON.stringify(pricesOf(many(40, (i) => ({ price: 8001 + i }))));
    expect(text).not.toMatch(/80[0-4]\d/);
    expect(text).not.toContain("48.85");
  });
});

describe("spellTowns", () => {
  it("takes the names of the schools, as those of the sales have no accents", () => {
    const prices = { "prices-92": { trends: [["Ville-les-Pres", 2], ["Hauts-de-Seine", 1]], squares: { a: [0] } } };
    const schools = { "schools-92": { "0920001A": { town: "Ville-les-Prés" } }, "sectors-92": { primary: [] } };
    expect(spellTowns(prices, schools)).toEqual({
      "prices-92": { trends: [["Ville-les-Prés", 2], ["Hauts-de-Seine", 1]], squares: { a: [0] } },
    });
    expect(spellTowns(prices, {})).toEqual(prices);
  });
});

describe("priceFiles", () => {
  it("keeps the published prices as long as the sales are the same", async () => {
    const resources = [
      { title: "DVF 2025", format: "csv.gz", url: "https://example.org/a/full-2025.csv.gz" },
      { title: "DVF 2026 (1er semestre)", format: "csv.gz", url: "https://example.org/b/full-2026-s1.csv.gz" },
      { title: "DVF 2024", format: "csv.gz", url: "https://example.org/c/full-2024.csv.gz" },
      { title: "DVF 2023", format: "csv.gz", url: "https://example.org/d/full-2023.csv.gz" },
      { title: "DVF, fichier unique", format: "csv.gz", url: "https://example.org/e/dvf.csv.gz" },
    ];
    const fetched = vi.fn(async (url: string) => {
      if (!url.includes("data.gouv.fr/api")) throw new Error(`Not expected: ${url}`);
      return Response.json({ resources });
    });
    vi.stubGlobal("fetch", fetched);
    const source = [
      "2",
      "https://example.org/c/full-2024.csv.gz",
      "https://example.org/a/full-2025.csv.gz",
      "https://example.org/b/full-2026-s1.csv.gz",
    ].join(" ");
    const online = (name: string) =>
      Promise.resolve(name === "prices" ? { from: "2024-07", until: "2026-06", source } : { name });
    const files = await priceFiles(online);
    expect(Object.keys(files)).toEqual(PRICE_FILES);
    expect(files["prices-75"]).toEqual({ name: "prices-75" });
    expect(fetched).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });

  it("does not make prices from a download that was cut", async () => {
    const file = gzipSync(lines(...Array.from({ length: 500 }, (_, i) => ({ ...FLAT, id_mutation: `${i}` }))).join("\n"));
    const resources = [{ url: "https://example.org/a/full-2026-s1.csv.gz" }];
    vi.stubGlobal("fetch", async (url: string) =>
      url.includes("data.gouv.fr/api") ? Response.json({ resources }) : new Response(file.subarray(0, file.length - 20))
    );
    await expect(priceFiles(() => Promise.reject(new Error("404")))).rejects.toThrow("full-2026-s1.csv.gz: cut");
    vi.unstubAllGlobals();
  });
});
