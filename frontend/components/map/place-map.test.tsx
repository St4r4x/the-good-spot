// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PlaceMap, type Aim, type PlaceMapProps } from "./place-map";

let height: number;
let resized: () => void;
beforeEach(() => {
  height = 480;
  // Leaflet reads these two.
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(400);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockImplementation(() => height);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(callback: () => void) {
        resized = callback;
      }
      observe() {}
      disconnect() {}
    }
  );
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const TOWN: Aim = { lat: 48.85, lon: 2.35, zoom: 14 };
// Within what is shown: the map slides there.
const STATION: Aim = { lat: 48.855, lon: 2.354, zoom: 14 };

const onLift = vi.fn<PlaceMapProps["onLift"]>();
const onLand = vi.fn<PlaceMapProps["onLand"]>();
const wait = (ms: number) => act(() => new Promise((resolve) => setTimeout(resolve, ms)));
const region = () => screen.getByRole("region", { name: "Carte à déplacer sous l'épingle" });
const resize = (to: number) =>
  act(async () => {
    height = to;
    resized();
  });
// What it said of a place chosen by hand.
const byHand = () => onLand.mock.calls.filter(([landing]) => landing?.isMoved);

async function show() {
  const map = (aim: Aim) => (
    <PlaceMap aim={aim} zone={null} outline={null} meters={null} onLift={onLift} onLand={onLand} />
  );
  const { rerender } = render(map(TOWN));
  await wait(400);
  onLift.mockReset();
  onLand.mockReset();
  return (aim: Aim) => rerender(map(aim));
}

describe("the map under the pin", () => {
  it("goes where it is asked to when it is resized on the way", async () => {
    const aimAt = await show();
    aimAt(STATION);
    await wait(60);
    // The address came, and the card under the map is higher.
    await resize(440);
    await wait(400);
    expect(byHand()).toEqual([]);
    expect(onLift).not.toHaveBeenCalled();
    // It is there: closer, it is about the same point.
    fireEvent.keyDown(region(), { keyCode: 187 });
    fireEvent.click(screen.getByRole("button", { name: "Zoomer" }));
    await wait(400);
    expect(byHand()).toEqual([]);
    expect(onLand.mock.lastCall![0]).toMatchObject({ lat: 48.855, lon: 2.354, isMoved: false });
  });

  it("goes to the last place it is asked to", async () => {
    const aimAt = await show();
    aimAt(STATION);
    await wait(60);
    aimAt({ lat: 48.846, lon: 2.346, zoom: 14 });
    await wait(400);
    expect(byHand()).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "Zoomer" }));
    await wait(400);
    expect(onLand.mock.lastCall![0]).toMatchObject({ lat: 48.846, lon: 2.346, isMoved: false });
  });

  it("stays on the same point when it is resized, however many times", async () => {
    await show();
    for (let to = 479; to > 460; to -= 1) await resize(to);
    fireEvent.click(screen.getByRole("button", { name: "Zoomer" }));
    await wait(400);
    expect(byHand()).toEqual([]);
    expect(onLand.mock.lastCall![0]).toMatchObject({ lat: 48.85, lon: 2.35, isMoved: false });
  });

  it("brings a point that is touched under the pin", async () => {
    await show();
    fireEvent.click(region(), { clientX: 260, clientY: 240 });
    await wait(900);
    expect(byHand()).toHaveLength(1);
    expect(byHand()[0][0]!.lon).toBeGreaterThan(2.352);
    expect(byHand()[0][0]!.lat).toBeCloseTo(48.85, 3);
  });

  it("listens to a hand that stops it on the way", async () => {
    const aimAt = await show();
    aimAt(STATION);
    await wait(60);
    fireEvent.pointerDown(region());
    fireEvent.click(region(), { clientX: 200, clientY: 400 });
    await wait(900);
    expect(byHand().length).toBeGreaterThan(0);
  });
});
