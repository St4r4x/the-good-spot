import { describe, expect, it, vi } from "vitest";
import { districtsOf, ZONE_FILES, zoneFiles, zonesOf } from "./zones.mjs";

const CSV = [
  "CODGEO;DEP;LIBGEO;Zonage ABC en vigueur depuis le 26 juin 2026",
  "01001;01;L'Abergement;C",
  "75056;75;Paris;Abis",
  "92999;92;Ville-lès-Prés;A",
  "77998;77;Le Hameau;B2",
].join("\r\n");

const square = (lon: number, lat: number) => [
  [lon, lat],
  [lon + 0.001, lat],
  // Of no use to draw it.
  [lon + 0.002, lat],
  [lon + 0.002, lat + 0.002],
  [lon, lat + 0.002],
  [lon, lat],
];
const district = (name: string, geometry: object | null, center = { lon: 2.25, lat: 48.85 }) => ({
  geometry,
  properties: { lib_qp: name, geo_point_2d: center },
});

describe("zonesOf", () => {
  it("gives the zone of each town of the region", () => {
    expect(zonesOf(`\ufeff${CSV}`)).toEqual({
      "75": { paris: "Abis" },
      "77": { hameau: "B2" },
      "92": { "ville pres": "A" },
    });
  });

  it("refuses a file that is not made in the same way any more", () => {
    expect(() => zonesOf("code,zone\n92999,A")).toThrow("Zones: nothing found");
    expect(() => zonesOf(CSV.replace(";Abis", ";D"))).toThrow("Zones: D for Paris");
  });
});

describe("districtsOf", () => {
  it("keeps the name and a simple outline", () => {
    const [found] = districtsOf([district("Les Prés", { type: "Polygon", coordinates: [square(2.25, 48.85)] })]);
    expect(found.name).toBe("Les Prés");
    expect(found.polygons).toHaveLength(1);
    expect(found.polygons[0][0]).toHaveLength(5);
  });

  it("draws a circle around the middle of one without an outline", () => {
    const [{ polygons }] = districtsOf([district("La Forêt", null)]);
    const [lon, lat] = polygons[0][0][0];
    expect(Math.hypot((lon - 2.25) * 73200, (lat - 48.85) * 111195)).toBeCloseTo(300, -1);
  });
});

describe("zoneFiles", () => {
  it("reads both sources", async () => {
    vi.stubGlobal("fetch", async (url: string) => {
      if (url.includes("data.gouv.fr/api")) {
        const resources = [
          { format: "csv", title: "Liste des 19 communes déclassées", url: "https://example.org/19.csv" },
          { format: "xlsx", title: "Liste ensemble des communes - Zonage ABC", url: "https://example.org/all.xlsx" },
          { format: "csv", title: "Liste ensemble des communes - Zonage ABC", url: "https://example.org/all.csv" },
        ];
        return Response.json({ resources });
      }
      if (url === "https://example.org/all.csv") return new Response(CSV);
      if (url.includes("qp-politiquedelaville")) return Response.json({ features: [district("Les Prés", null)] });
      throw new Error(`Not expected: ${url}`);
    });
    const files = await zoneFiles();
    expect(Object.keys(files)).toEqual(ZONE_FILES);
    expect(files.zones["75"].paris).toBe("Abis");
    expect(files.districts[0].name).toBe("Les Prés");
    vi.unstubAllGlobals();
  });
});
