import { describe, expect, it } from "vitest";
import type { Poi, PoiGroup } from "./api";
import { placeLayout } from "./place-layout";

// Their positions on the screen are given as they are.
const at = (x: number, y = 0, group: PoiGroup = "school"): Poi => ({
  lat: y,
  lon: x,
  name: `${group} ${x},${y}`,
  group,
  sport: null,
});
const layout = (places: Poi[], zoom: number) =>
  placeLayout(places, ({ lat, lon }) => ({ x: lon, y: lat }), zoom);
const line = (count: number, step: number, group?: PoiGroup) =>
  Array.from({ length: count }, (_, i) => at(i * step, 0, group));

describe("placeLayout", () => {
  it("gives an icon to each place that has room for it, and a dot to the others", () => {
    const places = [at(0), at(12), at(200)];
    const { icons, dots } = layout(places, 15);
    expect(icons.map((icon) => icon.poi)).toEqual([places[0], places[2]]);
    expect(dots).toEqual([places[1]]);
  });

  it("lets more of them in as the map is zoomed", () => {
    const places = line(10, 34);
    const icons = [14, 15, 16].map((zoom) => layout(places, zoom).icons.length);
    expect(icons).toEqual([...icons].sort((a, b) => a - b));
    expect(icons[2]).toBe(10);
  });

  it("only draws dots of a common type from far, but still shows where the rare ones are", () => {
    const schools = line(60, 100);
    const padel = at(5, 0, "padel");
    const { icons, dots } = layout([...schools, padel], 12);
    expect(icons.map((icon) => icon.poi)).toEqual([padel]);
    expect(dots).toHaveLength(60);
  });

  it("gives the place to the rarest type", () => {
    const padel = at(10, 0, "padel");
    const { icons } = layout([at(0), at(500), padel], 15);
    expect(icons.map((icon) => icon.poi)).toContain(padel);
    expect(icons).toHaveLength(2);
  });

  it("does not stack dots: only their texture matters", () => {
    const { dots } = layout(line(2000, 0.5), 12);
    expect(dots.length).toBeGreaterThan(100);
    expect(dots.length).toBeLessThan(400);
  });

  it("puts those at the same address side by side once close", () => {
    const places = [at(0), at(0, 0, "childcare"), at(1)];
    expect(layout(places, 16).icons).toHaveLength(1);
    const { icons, dots } = layout(places, 17);
    expect(dots).toEqual([]);
    expect(icons.map((icon) => icon.poi)).toHaveLength(3);
    const spots = icons.map(({ poi, dx, dy }) => [poi.lon + dx, poi.lat + dy]);
    for (const [i, a] of spots.entries()) {
      for (const b of spots.slice(i + 1)) {
        expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeGreaterThanOrEqual(27);
      }
    }
    // The first one stays where it is.
    expect(icons[0]).toMatchObject({ dx: 0, dy: 0 });
  });

  it("does not depend on what is on the screen, so that nothing jumps while moving", () => {
    const places = line(50, 20);
    expect(layout(places, 15)).toEqual(layout(places, 15));
  });
});
