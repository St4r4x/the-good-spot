// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, type Poi, type PoiGroup } from "./api";
import type { PolygonFeature } from "./geo";
import { searchPlaces, type PlaceSearch } from "./places";
import type { Outline } from "./pois";
import { usePois } from "./use-pois";

vi.mock("./places", () => ({ searchPlaces: vi.fn() }));

const zoneAt = (lon: number): PolygonFeature => ({
  type: "Feature",
  properties: {},
  geometry: {
    type: "Polygon",
    coordinates: [[[lon, 48], [lon + 1, 48], [lon + 1, 49], [lon, 49], [lon, 48]]],
  },
});
const paris = zoneAt(2);
const REGION: Outline = [[0, 40], [9, 40], [9, 50], [0, 40]];
const poi = (group: PoiGroup, lon = 2.5): Poi => ({ lat: 48.5, lon, name: group, group });
const fetchMock = vi.mocked(searchPlaces);

const renderPois = (zone: PolygonFeature | null, groups: PoiGroup[]) =>
  renderHook((props) => usePois(props.zone, props.groups), { initialProps: { zone, groups } });
const names = (hook: ReturnType<typeof renderPois>) => hook.result.current.pois.map((p) => p.name);

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (_zone, groups) => ({
    pois: groups.map((g) => poi(g)),
    within: REGION, partial: false,
  }));
});
afterEach(cleanup);

describe("usePois", () => {
  it("asks for nothing without a zone or a group", () => {
    renderPois(null, ["parks"]);
    renderPois(paris, []);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("tells the places inside the zone from those around it", async () => {
    fetchMock.mockResolvedValue({ pois: [poi("parks"), poi("parks", 3.01)], within: REGION, partial: false });
    const hook = renderPois(paris, ["parks"]);
    await waitFor(() => expect(names(hook)).toEqual(["parks"]));
    expect(hook.result.current.around.map((p) => p.lon)).toEqual([2.5, 3.01]);
  });

  it("says where the places of each group are all known", async () => {
    fetchMock.mockResolvedValueOnce({ pois: [], within: REGION, partial: false });
    const hook = renderPois(paris, ["parks"]);
    expect(hook.result.current.within).toEqual({});
    // Even when nothing was found.
    await waitFor(() => expect(hook.result.current.within).toEqual({ parks: REGION }));
    fetchMock.mockResolvedValueOnce({ pois: [poi("health")], within: null, partial: true });
    hook.rerender({ zone: paris, groups: ["parks", "health"] });
    await waitFor(() => expect(hook.result.current.error).toMatch(/incomplète/));
    expect(hook.result.current.within).toEqual({ parks: REGION });
  });

  it("asks once per group and zone, and only shows the groups in use", async () => {
    const hook = renderPois(paris, ["parks"]);
    await waitFor(() => expect(names(hook)).toEqual(["parks"]));

    hook.rerender({ zone: paris, groups: ["parks", "health"] });
    await waitFor(() => expect(names(hook)).toEqual(["parks", "health"]));
    expect(fetchMock.mock.calls.map(([, groups]) => groups)).toEqual([["parks"], ["health"]]);

    hook.rerender({ zone: paris, groups: ["health"] });
    expect(names(hook)).toEqual(["health"]);
    hook.rerender({ zone: paris, groups: ["parks"] });
    expect(names(hook)).toEqual(["parks"]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("starts again in a new zone, ignoring an answer about the old one", async () => {
    let answerOld: (answer: PlaceSearch) => void = () => {};
    fetchMock.mockReturnValueOnce(new Promise((resolve) => (answerOld = resolve)));
    const hook = renderPois(paris, ["parks"]);
    const elsewhere = zoneAt(5);
    fetchMock.mockResolvedValueOnce({ pois: [poi("parks", 5.5)], within: REGION, partial: false });
    hook.rerender({ zone: elsewhere, groups: ["parks"] });
    await waitFor(() => expect(hook.result.current.pois).toHaveLength(1));

    await act(async () => answerOld({ pois: [poi("parks", 5.2)], within: REGION, partial: false }));
    expect(hook.result.current.pois.map((p) => p.lon)).toEqual([5.5]);
  });

  it("shows an incomplete list and says so, without asking for the same again", async () => {
    fetchMock.mockResolvedValueOnce({ pois: [poi("parks")], within: null, partial: true });
    const hook = renderPois(paris, ["parks"]);
    await waitFor(() => expect(hook.result.current.error).toMatch(/incomplète/));
    expect(names(hook)).toEqual(["parks"]);

    hook.rerender({ zone: paris, groups: [] });
    expect(hook.result.current.error).toBeNull();
    hook.rerender({ zone: paris, groups: ["parks"] });
    expect(hook.result.current.error).toMatch(/incomplète/);
    expect(names(hook)).toEqual(["parks"]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("explains a failure and asks again next time", async () => {
    fetchMock.mockRejectedValueOnce(new ApiError("Limite atteinte"));
    const hook = renderPois(paris, ["parks"]);
    await waitFor(() => expect(hook.result.current.error).toBe("Limite atteinte"));

    hook.rerender({ zone: paris, groups: [] });
    hook.rerender({ zone: paris, groups: ["parks"] });
    await waitFor(() => expect(names(hook)).toEqual(["parks"]));
    expect(hook.result.current.error).toBeNull();
  });
});
