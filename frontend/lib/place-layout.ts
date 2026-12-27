import type { Poi, PoiGroup } from "@/lib/api";

export type PlaceIcon = {
  poi: Poi;
  // How far it is moved, in pixels, to be seen next to another one.
  dx: number;
  dy: number;
};

type Point = { x: number; y: number };

// The icons are 26 px wide.
const SIDE_BY_SIDE = 28;

// From there, a common type gets icons and not only dots.
export const ICONS_ZOOM = 14;
// Below it, a type with more places than this would cover the map.
const RARE = 40;
// From there, no place is left hidden under another one.
const ALL_ZOOM = 17;

// Between two icons: the closer the map, the more of them.
function iconSpacing(zoom: number): number {
  if (zoom < ICONS_ZOOM) return 34;
  if (zoom < 15) return 76;
  return zoom < 16 ? 42 : SIDE_BY_SIDE;
}

export function dotRadius(zoom: number): number {
  if (zoom < 13) return 1.3;
  return zoom < ICONS_ZOOM ? 1.8 : 2.8;
}

// The points already drawn, by square of the size of the gap to keep.
function keepApart(gap: number) {
  const squares = new Map<string, Point[]>();
  const square = ({ x, y }: Point) => [Math.floor(x / gap), Math.floor(y / gap)];
  return {
    isFree(point: Point): boolean {
      const [column, row] = square(point);
      for (let i = column - 1; i <= column + 1; i++) {
        for (let j = row - 1; j <= row + 1; j++) {
          const near = squares.get(`${i},${j}`);
          if (near?.some(({ x, y }) => Math.hypot(x - point.x, y - point.y) < gap)) return false;
        }
      }
      return true;
    },
    add(point: Point) {
      const key = square(point).join(",");
      const points = squares.get(key);
      if (points) points.push(point);
      else squares.set(key, [point]);
    },
  };
}

const AROUND: Point[] = Array.from({ length: 6 }, (_, i) => ({
  // A little more than the gap, for those that are not at exactly the same point.
  x: 33 * Math.cos((i * Math.PI) / 3),
  y: 33 * Math.sin((i * Math.PI) / 3),
}));
const HERE: Point[] = [{ x: 0, y: 0 }];

// What each place is drawn as at this zoom: an icon where there is room for one,
// the rarest types first, and otherwise a dot. No number to read, and the same place
// always looks the same while the map moves.
export function placeLayout(
  places: Poi[],
  project: (poi: Poi) => Point,
  zoom: number
): { icons: PlaceIcon[]; dots: Poi[] } {
  const counts = new Map<PoiGroup, number>();
  for (const { group } of places) counts.set(group, (counts.get(group) ?? 0) + 1);
  const count = (poi: Poi) => counts.get(poi.group)!;

  const icons: PlaceIcon[] = [];
  const dots: Poi[] = [];
  const drawnIcons = keepApart(iconSpacing(zoom));
  // On top of each other, dots would only be a stain.
  const drawnDots = keepApart(zoom < ICONS_ZOOM ? 7 : 10);

  for (const poi of [...places].sort((a, b) => count(a) - count(b))) {
    const point = project(poi);
    if (zoom >= ICONS_ZOOM || count(poi) <= RARE) {
      const spots = zoom >= ALL_ZOOM ? [...HERE, ...AROUND] : HERE;
      const move = spots.find(({ x, y }) => drawnIcons.isFree({ x: point.x + x, y: point.y + y }));
      if (move) {
        drawnIcons.add({ x: point.x + move.x, y: point.y + move.y });
        icons.push({ poi, dx: move.x, dy: move.y });
        continue;
      }
    }
    if (!drawnDots.isFree(point)) continue;
    drawnDots.add(point);
    dots.push(poi);
  }
  return { icons, dots };
}
