import { describe, expect, it } from "vitest";
import { visiblePadding } from "./map-padding";

const rect = (left: number, top: number, right: number, bottom: number) => ({
  left,
  top,
  right,
  bottom,
});

describe("visiblePadding", () => {
  const LIST = rect(16, 16, 388, 784);
  const SHEET = rect(400, 16, 772, 700);

  it("pads the left side as far as the last panel goes (desktop)", () => {
    const leftOf = (...panels: (typeof LIST)[]) =>
      visiblePadding(rect(0, 0, 1280, 800), panels).paddingTopLeft[0];
    expect(leftOf(LIST)).toBe(412);
    expect(leftOf(LIST, SHEET)).toBe(796);
  });

  it("pads the bottom for a card across the map (mobile)", () => {
    expect(visiblePadding(rect(0, 0, 390, 776), [rect(12, 600, 378, 756)])).toEqual({
      paddingTopLeft: [24, 24],
      paddingBottomRight: [24, 200],
    });
  });

  it("falls back to an even margin without a panel", () => {
    expect(visiblePadding(rect(0, 0, 390, 844), [])).toEqual({
      paddingTopLeft: [24, 24],
      paddingBottomRight: [24, 24],
    });
  });

  it("reserves what lies along the top edge", () => {
    const padding = visiblePadding(rect(0, 0, 390, 844), [], rect(0, 80, 390, 124));
    expect(padding.paddingTopLeft).toEqual([24, 148]);
  });
});
