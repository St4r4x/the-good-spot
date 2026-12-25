import { describe, expect, it } from "vitest";
import { visiblePadding } from "./map-padding";

const rect = (left: number, top: number, right: number, bottom: number) => ({
  left,
  top,
  right,
  bottom,
});

describe("visiblePadding", () => {
  it("pads the left side when the panel floats beside the map (desktop)", () => {
    expect(visiblePadding(rect(0, 0, 1280, 800), rect(16, 16, 396, 784))).toEqual({
      paddingTopLeft: [420, 24],
      paddingBottomRight: [24, 24],
    });
  });

  it("pads the bottom when the panel is a full-width sheet (mobile)", () => {
    expect(visiblePadding(rect(0, 0, 390, 844), rect(0, 774, 390, 844))).toEqual({
      paddingTopLeft: [24, 24],
      paddingBottomRight: [24, 94],
    });
  });

  it("falls back to an even margin without a panel", () => {
    expect(visiblePadding(rect(0, 0, 390, 844), null)).toEqual({
      paddingTopLeft: [24, 24],
      paddingBottomRight: [24, 24],
    });
  });

  it("reserves what lies along the top edge", () => {
    const padding = visiblePadding(rect(0, 0, 390, 844), null, rect(0, 80, 390, 124));
    expect(padding.paddingTopLeft).toEqual([24, 148]);
  });
});
