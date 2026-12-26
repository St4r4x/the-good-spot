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
const REGION = [[2, 48], [3, 48], [3, 49], [2, 49], [2, 48]];
const FILES: Record<string, unknown> = {
  index: { date: "2026-12-01", area: REGION },
  school: [[48.85, 2.35, "Jules Ferry", "0750001A"], [48.89, 2.41, "En face"], [48.2, 2.35, "Loin"]],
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
  askServer = vi.mocked((await import("./api")).fetchPois).mockReset();
}

beforeEach(async () => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockClear();
  await open();
});

describe("searchPlaces", () => {
  it("finds the places of the region in its files, near the zone or not", async () => {
    const found = await places.searchPlaces(zone(2.3, 2.4), ["school", "sport"]);
    expect(names(found)).toEqual(["Jules Ferry", "En face", "Loin", null]);
    expect([found.within, found.partial]).toEqual([REGION, false]);
    expect(found.pois[0]).toMatchObject({ schoolId: "0750001A" });
    expect(found.pois[3]).toEqual({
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

  it("says that some are missing when the zone goes past the region", async () => {
    const found = await places.searchPlaces(zone(2.3, 3.1), ["school"]);
    // Those of the region are all there.
    expect([found.pois.length, found.within, found.partial]).toEqual([3, REGION, true]);
    expect(askServer).not.toHaveBeenCalled();
  });

  it("only knows what the server searched, or nothing when some are missing", async () => {
    askServer.mockResolvedValue({ pois: [], partial: false });
    const { within } = await places.searchPlaces(zone(5.3, 5.4), ["school"]);
    const [area] = askServer.mock.calls[0];
    expect(within).toContainEqual([area[0], area[1]]);
    expect(within).toContainEqual([area[2], area[3]]);
    askServer.mockResolvedValue({ pois: [], partial: true });
    expect(await places.searchPlaces(zone(5.3, 5.4), ["school"])).toMatchObject({
      within: null,
      partial: true,
    });
  });

  it("explains a file that does not load, and tries again next time", async () => {
    fetchMock.mockImplementationOnce(fetchMock.getMockImplementation()!);
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    await expect(places.searchPlaces(zone(2.3, 2.4), ["school"])).rejects.toThrow(/connexion/);
    expect(names(await places.searchPlaces(zone(2.3, 2.4), ["school"]))).toHaveLength(3);
  });
});
