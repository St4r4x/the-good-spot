import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import { fetchPois, type Poi } from "./api";
import type { PolygonFeature } from "./geo";

vi.mock("./api", async (original) => ({
  ...(await original<typeof import("./api")>()),
  fetchPois: vi.fn(),
}));

const zone = (west: number, east: number): PolygonFeature => ({
  type: "Feature",
  properties: {},
  geometry: {
    type: "Polygon",
    coordinates: [[[west, 48.8], [east, 48.8], [east, 48.9], [west, 48.9], [west, 48.8]]],
  },
});
const FILES: Record<string, unknown> = {
  index: { date: "2026-12-01", area: [[2, 48], [3, 48], [3, 49], [2, 49], [2, 48]] },
  school: [[48.85, 2.35, "Jules Ferry"], [48.89, 2.41, "En face"], [48.2, 2.35, "Trop loin"]],
  sport: [[48.85, 2.35, null, "tennis"]],
};
const other = (lon: number, name: string): Poi => ({ lat: 48.85, lon, name, group: "school" });

const fetchMock = vi.fn(async (url: string) => {
  const content = FILES[url.match(/\/places\/(.+)\.json$/)![1]];
  return { ok: content !== undefined, status: 404, json: async () => content } as Response;
});
const names = ({ pois }: { pois: Poi[] }) => pois.map((p) => p.name);

let places: typeof import("./places");
let askServer: Mock<typeof fetchPois>;

// As on a page that was just opened: nothing is loaded yet.
async function open() {
  vi.resetModules();
  places = await import("./places");
  askServer = vi.mocked((await import("./api")).fetchPois);
}

beforeEach(async () => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockClear();
  await open();
});

describe("searchPlaces", () => {
  it("finds the places of the region in its files, near the zone too", async () => {
    const found = await places.searchPlaces(zone(2.3, 2.4), ["school", "sport"]);
    expect(names(found)).toEqual(["Jules Ferry", "En face", null]);
    expect(found.partial).toBe(false);
    expect(found.pois[2]).toEqual({
      lat: 48.85,
      lon: 2.35,
      name: null,
      group: "sport",
      sport: "tennis",
    });
    expect(askServer).not.toHaveBeenCalled();
  });

  it("loads each file once", async () => {
    await places.searchPlaces(zone(2.3, 2.4), ["school"]);
    await places.searchPlaces(zone(2.5, 2.6), ["school", "sport"]);
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      "/places/index.json",
      "/places/school.json",
      "/places/sport.json",
    ]);
  });

  it("asks the server for another region, or without the files", async () => {
    askServer.mockResolvedValue({ pois: [other(5.35, "Lyon")], partial: false });
    expect(names(await places.searchPlaces(zone(5.3, 5.4), ["school"]))).toEqual(["Lyon"]);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await open();
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    askServer.mockResolvedValue({ pois: [other(2.35, "Ici")], partial: false });
    expect(names(await places.searchPlaces(zone(2.3, 2.4), ["school"]))).toEqual(["Ici"]);
    expect(await places.placesDate()).toBe("2026-12-01");
  });

  it("completes the files across the border, without repeating", async () => {
    const answer = { pois: [other(2.96, "Déjà là"), other(3.05, "Au-delà")], partial: false };
    askServer.mockResolvedValueOnce(answer);
    const across = zone(2.3, 3.1);
    const found = await places.searchPlaces(across, ["school"]);
    expect(names(found)).toEqual(["Jules Ferry", "En face", "Au-delà"]);
    expect(found.partial).toBe(false);

    askServer.mockRejectedValueOnce(new Error("quota"));
    const without = await places.searchPlaces(across, ["school"]);
    expect([names(without).length, without.partial]).toEqual([2, true]);
  });

  it("explains a file that does not load, and tries again next time", async () => {
    fetchMock.mockImplementationOnce(fetchMock.getMockImplementation()!);
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    await expect(places.searchPlaces(zone(2.3, 2.4), ["school"])).rejects.toThrow(/connexion/);
    expect(names(await places.searchPlaces(zone(2.3, 2.4), ["school"]))).toHaveLength(2);
  });
});
