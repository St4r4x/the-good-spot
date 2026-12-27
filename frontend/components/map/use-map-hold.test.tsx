// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type L from "leaflet";
import { useEffect, useRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useMapHold } from "./use-map-hold";

const onHold = vi.fn();
// What the map and its markers are told.
const onClick = vi.fn();
const onMenu = vi.fn();

function Map() {
  const ref = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  useEffect(() => {
    mapRef.current = {
      getContainer: () => ref.current!,
      mouseEventToLatLng: ({ clientX, clientY }: MouseEvent) => ({ lat: clientY, lng: clientX }),
    } as unknown as L.Map;
  }, []);
  useMapHold(mapRef, onHold);
  return (
    <div ref={ref} data-testid="map" onClick={onClick} onContextMenu={onMenu}>
      <button className="leaflet-marker-icon">Logement</button>
      <i data-testid="station" />
    </div>
  );
}
const area = () => screen.getByTestId("map");
const ring = () => document.querySelector(".hold-ring");
const pointer = (type: string, [clientX, clientY]: [number, number], over: object = {}) =>
  fireEvent(
    (over as { on?: Element }).on ?? area(),
    new PointerEvent(type, { bubbles: true, pointerType: "touch", isPrimary: true, clientX, clientY, ...over })
  );
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

beforeEach(() => {
  vi.useFakeTimers();
  [onHold, onClick, onMenu].forEach((mock) => mock.mockClear());
  render(<Map />);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("a finger that stays on the map", () => {
  it("draws a ring, then says where it is", () => {
    pointer("pointerdown", [40, 60]);
    wait(80);
    expect(ring()).toBeNull();
    wait(100);
    expect(ring()).toBeTruthy();
    pointer("pointermove", [43, 62]);
    wait(400);
    expect(onHold.mock.calls).toEqual([[{ lat: 60, lon: 40 }]]);
    expect(ring()).toBeNull();
    // What comes when it is lifted is not another touch, even on what is under it.
    pointer("pointerup", [43, 62]);
    fireEvent.contextMenu(screen.getByTestId("station"));
    fireEvent.click(screen.getByTestId("station"));
    expect([onClick, onMenu].map((mock) => mock.mock.calls.length)).toEqual([0, 0]);
    pointer("pointerdown", [40, 60]);
    pointer("pointerup", [40, 60]);
    fireEvent.click(area());
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("is not one that moves, is lifted, or is joined by another", () => {
    pointer("pointerdown", [40, 60]);
    pointer("pointermove", [40, 90]);
    wait(1000);
    pointer("pointerdown", [40, 60]);
    wait(200);
    pointer("pointerup", [40, 60]);
    wait(1000);
    pointer("pointerdown", [40, 60]);
    pointer("pointerdown", [90, 60], { isPrimary: false });
    wait(1000);
    expect(onHold).not.toHaveBeenCalled();
    expect(ring()).toBeNull();
  });

  it("is not a mouse, nor on a marker", () => {
    pointer("pointerdown", [40, 60], { pointerType: "mouse" });
    wait(1000);
    pointer("pointerdown", [40, 60], { on: screen.getByRole("button") });
    wait(1000);
    expect(onHold).not.toHaveBeenCalled();
  });

  it("is told once when the phone tells it first", () => {
    pointer("pointerdown", [40, 60]);
    wait(400);
    fireEvent.contextMenu(area());
    wait(1000);
    expect(onHold).not.toHaveBeenCalled();
    expect(onMenu).toHaveBeenCalledTimes(1);
    fireEvent.click(area());
    expect(onClick).not.toHaveBeenCalled();
  });
});
