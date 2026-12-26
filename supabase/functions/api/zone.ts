// The outline of what is within reach on foot around thousands of stops. Merging
// thousands of circles is too slow here: this measures, on a grid, how far each point
// is inside the nearest circle, then draws the line where that is zero.
// @ts-types="@types/d3-contour"
import { contours } from "d3-contour";
import type { Point } from "./http.ts";

// In metres per minute as the crow flies. Streets make the real walk longer: this
// gives zones within 2 to 3 minutes of the detailed trips, on average.
const WALKING_SPEED = 60;
// Longest walk between a stop and a door in the detailed trips.
const MAX_WALK_MINUTES = 15;
const MAX_WALK_ONLY_MINUTES = 30;
// In metres.
const CELL = 50;
const TOLERANCE = 15;
const SMALLEST_HOLE = 40_000;

type Position = [number, number];
export type MultiPolygon = { type: "MultiPolygon"; coordinates: Position[][][] };
export type Stop = { place: { lat: number; lon: number }; duration: number };
type Circle = { x: number; y: number; radius: number };

export type Circles = {
  add: (stops: Stop[]) => void;
  all: () => Circle[];
  // Metres per degree, near enough at this scale.
  scale: Position;
};

export function reachOnFoot([lat, lon]: Point, minutes: number): Circles {
  const scale: Position = [111_320 * Math.cos((lat * Math.PI) / 180), 110_540];
  const best = new Map<string, Circle>();
  const start = {
    x: lon * scale[0],
    y: lat * scale[1],
    radius: Math.min(minutes, MAX_WALK_ONLY_MINUTES) * WALKING_SPEED,
  };
  return {
    scale,
    add(stops) {
      for (const { place, duration } of stops) {
        const left = Math.min(minutes - duration, MAX_WALK_MINUTES);
        if (left <= 0) continue;
        const [x, y] = [place.lon * scale[0], place.lat * scale[1]];
        const radius = left * WALKING_SPEED;
        // Platforms of a same station: only the best of each 60 m square is kept.
        const square = `${Math.round(x / 60)},${Math.round(y / 60)}`;
        if (radius > (best.get(square)?.radius ?? 0)) best.set(square, { x, y, radius });
      }
    },
    all: () => [start, ...best.values()],
  };
}

export function zoneOf({ all, scale }: Circles): MultiPolygon {
  const circles = all();
  const box = { x1: Infinity, y1: Infinity, x2: -Infinity, y2: -Infinity };
  for (const { x, y, radius } of circles) {
    box.x1 = Math.min(box.x1, x - radius);
    box.y1 = Math.min(box.y1, y - radius);
    box.x2 = Math.max(box.x2, x + radius);
    box.y2 = Math.max(box.y2, y + radius);
  }
  // Room for the outline all around.
  const [left, bottom] = [box.x1 - 2 * CELL, box.y1 - 2 * CELL];
  const width = Math.ceil((box.x2 - left) / CELL) + 3;
  const height = Math.ceil((box.y2 - bottom) / CELL) + 3;

  const depth = new Float32Array(width * height).fill(-CELL);
  for (const { x, y, radius } of circles) {
    const [cx, cy, reach] = [(x - left) / CELL, (y - bottom) / CELL, radius / CELL + 1];
    const lastColumn = Math.min(width - 1, Math.floor(cx + reach));
    const lastRow = Math.min(height - 1, Math.floor(cy + reach));
    for (let row = Math.max(0, Math.ceil(cy - reach)); row <= lastRow; row++) {
      for (let column = Math.max(0, Math.ceil(cx - reach)); column <= lastColumn; column++) {
        const inside = radius - CELL * Math.sqrt((column - cx) ** 2 + (row - cy) ** 2);
        const cell = row * width + column;
        if (inside > depth[cell]) depth[cell] = inside;
      }
    }
  }

  // Its types only know plain arrays. It places each value in the middle of a cell.
  const outline = contours().size([width, height])
    .contour(depth as unknown as number[], 0).coordinates as Position[][][];
  const toMetres = ([column, row]: number[]): Position => [
    left + (column - 0.5) * CELL,
    bottom + (row - 0.5) * CELL,
  ];
  const toDegrees = ([x, y]: Position): Position => [
    Number((x / scale[0]).toFixed(5)),
    Number((y / scale[1]).toFixed(5)),
  ];
  return {
    type: "MultiPolygon",
    coordinates: outline.map((polygon) =>
      polygon
        .map((ring) => ring.map(toMetres))
        .filter((ring, i) => i === 0 || Math.abs(areaOf(ring)) >= SMALLEST_HOLE)
        .map((ring) => simplify(ring).map(toDegrees))
    ),
  };
}

function areaOf(ring: Position[]): number {
  let sum = 0;
  for (let i = 1; i < ring.length; i++) {
    sum += ring[i - 1][0] * ring[i][1] - ring[i][0] * ring[i - 1][1];
  }
  return sum / 2;
}

// Leaves out the points less than TOLERANCE away from the line without them
// (Douglas-Peucker). The first one and the middle one stay, so a ring stays a ring.
function simplify(ring: Position[]): Position[] {
  const last = ring.length - 1;
  const middle = Math.floor(last / 2);
  const kept = new Set([0, middle, last]);
  const parts = [[0, middle], [middle, last]];
  for (let part = parts.pop(); part; part = parts.pop()) {
    const [start, end] = part;
    let [farthest, distance] = [0, TOLERANCE];
    for (let i = start + 1; i < end; i++) {
      const d = distanceToSegment(ring[i], ring[start], ring[end]);
      if (d > distance) [farthest, distance] = [i, d];
    }
    if (farthest) {
      kept.add(farthest);
      parts.push([start, farthest], [farthest, end]);
    }
  }
  return ring.filter((_, i) => kept.has(i));
}

function distanceToSegment([x, y]: Position, [x1, y1]: Position, [x2, y2]: Position): number {
  const [dx, dy] = [x2 - x1, y2 - y1];
  const along = ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy || 1);
  const t = Math.max(0, Math.min(1, along));
  return Math.hypot(x - x1 - t * dx, y - y1 - t * dy);
}
