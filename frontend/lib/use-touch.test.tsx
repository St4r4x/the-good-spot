// @vitest-environment jsdom
import { drag, interrupt, lift, move, press, touch } from "@/components/touch-fixtures";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useTouch, type Touch } from "./use-touch";

const onMove = vi.fn();
const onEnd = vi.fn();
const onHold = vi.fn();

function Box(over: Partial<Touch>) {
  const ref = useRef<HTMLDivElement>(null);
  useTouch(ref, { axis: "x", onMove, onEnd, onHold, ...over });
  return (
    <div ref={ref} data-testid="box">
      <input aria-label="Prix" />
    </div>
  );
}
const box = () => screen.getByTestId("box");

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("useTouch", () => {
  it("follows a finger one way, instead of the browser", () => {
    render(<Box />);
    press(box());
    expect(move(box(), [205, 200]).defaultPrevented).toBe(false);
    expect(onMove).not.toHaveBeenCalled();
    expect(move(box(), [230, 205]).defaultPrevented).toBe(true);
    expect(move(box(), [140, 260]).defaultPrevented).toBe(true);
    // Not a tap on what is under it.
    expect(lift(box()).defaultPrevented).toBe(true);
    expect(onMove.mock.calls).toEqual([[30], [-60]]);
    expect(onEnd.mock.calls).toEqual([[-60]]);
  });

  it("leaves the other way to the browser, for the whole gesture", () => {
    render(<Box />);
    press(box());
    expect(move(box(), [205, 230]).defaultPrevented).toBe(false);
    expect(move(box(), [300, 230]).defaultPrevented).toBe(false);
    expect(lift(box()).defaultPrevented).toBe(false);
    expect(onMove).not.toHaveBeenCalled();
    expect(onEnd).not.toHaveBeenCalled();
  });

  it("only follows what is asked for", () => {
    render(<Box axis="y" follows={(distance) => distance > 0} />);
    drag(box(), [0, -80]);
    expect(onMove).not.toHaveBeenCalled();
    drag(box(), [0, 80]);
    expect(onEnd.mock.calls).toEqual([[80]]);
  });

  it("goes back to nothing when it is interrupted, or with a second finger", () => {
    render(<Box />);
    press(box());
    move(box(), [300, 200]);
    interrupt(box());
    expect(onEnd.mock.calls).toEqual([[0]]);
    press(box());
    move(box(), [300, 200]);
    touch(box(), "touchStart", [[300, 200], [100, 200]]);
    expect(onEnd.mock.calls).toEqual([[0], [0]]);
  });

  it("leaves a field alone", () => {
    render(<Box />);
    drag(screen.getByLabelText("Prix"), [100, 0]);
    expect(onMove).not.toHaveBeenCalled();
  });

  it("tells a long press from a tap and from a move", () => {
    render(<Box />);
    press(box());
    vi.advanceTimersByTime(300);
    expect(lift(box()).defaultPrevented).toBe(false);
    vi.advanceTimersByTime(1000);
    press(box());
    move(box(), [200, 240]);
    vi.advanceTimersByTime(1000);
    lift(box());
    expect(onHold).not.toHaveBeenCalled();
    press(box());
    vi.advanceTimersByTime(500);
    expect(onHold).toHaveBeenCalledTimes(1);
    // The one of Android comes later, and does not open its own menu.
    expect(fireEvent.contextMenu(box())).toBe(false);
    expect(move(box(), [200, 260]).defaultPrevented).toBe(true);
    expect(lift(box()).defaultPrevented).toBe(true);
    expect(onHold).toHaveBeenCalledTimes(1);
    expect(onEnd).not.toHaveBeenCalled();
  });

  it("takes a right click for a long press", () => {
    render(<Box />);
    expect(fireEvent.contextMenu(box())).toBe(false);
    expect(onHold).toHaveBeenCalledTimes(1);
  });

  it("leaves the menu of the browser where there is no other", () => {
    render(<Box onHold={undefined} />);
    expect(fireEvent.contextMenu(box())).toBe(true);
  });
});
