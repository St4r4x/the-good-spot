import { describe, expect, it } from "vitest";
import { buildTransit } from "./build-transit.mjs";

const trace = (over: object, coordinates = [[2.3, 48.8], [2.31, 48.81]]) => ({
  properties: { idf: 1, mode: "METRO", res_com: "METRO 2", colourweb_hexa: "0055c8", ...over },
  geometry: { type: "LineString", coordinates },
});
const stop = (name: string, id: number, line: string, lon: number, lat: number) => ({
  properties: { nom_zdc: name, id_ref_zdc: id, res_com: line, geo_point_2d: { lon, lat } },
});
const build = (traces: object[], stops: object[] = []) =>
  buildTransit({ features: traces }, { features: stops });

describe("buildTransit", () => {
  it("orders lines by mode then number and names them as people do", () => {
    const { lines } = build([
      trace({ res_com: "TRAM 3a", mode: "TRAMWAY" }),
      trace({ res_com: "RER A", mode: "RER" }),
      trace({ res_com: "METRO 10" }),
      trace({}),
    ]);
    expect(lines.map((l) => l.name)).toEqual(["2", "10", "A", "T3a"]);
  });

  it("merges the segments of a line, whatever the ones without a colour", () => {
    const { lines } = build([trace({ colourweb_hexa: null }), trace({}), trace({})]);
    expect(lines).toHaveLength(1);
    expect(lines[0].color).toBe("#0055c8");
    expect(lines[0].paths).toHaveLength(3);
    expect(lines[0].paths[0][0]).toEqual([48.8, 2.3]);
  });

  it("leaves out regional trains and what is outside the region", () => {
    expect(build([trace({ mode: "TER", res_com: "TER" }), trace({ idf: 0 })]).lines).toEqual([]);
  });

  it("groups the stops of a station and ignores lines that are not drawn", () => {
    const { stations } = build(
      [trace({}), trace({ res_com: "RER A", mode: "RER" })],
      [
        stop("Nation", 1, "RER A", 2.3, 48.8),
        stop("Nation", 1, "METRO 2", 2.4, 48.9),
        stop("Nation", 1, "TER", 9, 9),
        stop("Ailleurs", 2, "ORLYVAL", 2.3, 48.7),
      ]
    );
    expect(stations).toEqual([{ name: "Nation", lat: 48.85, lon: 2.35, lines: [0, 1] }]);
  });
});
