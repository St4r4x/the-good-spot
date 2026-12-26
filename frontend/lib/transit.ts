import { isPointInPolygon, type PolygonFeature } from "./geo";
import { MAP_COLORS } from "./map-colors";
import { asset } from "./site";

export type TransitMode = "metro" | "rer" | "train" | "tram" | "cable";

export type TransitLine = {
  name: string;
  mode: TransitMode;
  color: string;
  paths: [number, number][][];
};

// `lines` holds positions in Transit.lines, already sorted by mode.
export type Station = { name: string; lat: number; lon: number; lines: number[] };

export type Transit = { lines: TransitLine[]; stations: Station[] };

const MODE_LABELS: Record<TransitMode, string> = {
  metro: "Métro",
  rer: "RER",
  train: "Train",
  tram: "Tram",
  cable: "Câble",
};

// Built by scripts/build-transit.mjs.
export async function fetchTransit(): Promise<Transit> {
  const response = await fetch(asset("/transit-idf.json"));
  if (!response.ok) throw new Error(`transit-idf.json: HTTP ${response.status}`);
  return response.json();
}

export function stationsInZone(stations: Station[], zone: PolygonFeature | null): Station[] {
  return zone ? stations.filter((s) => isPointInPolygon([s.lon, s.lat], zone)) : [];
}

export function linesByMode(
  station: Station,
  lines: TransitLine[]
): { label: string; lines: TransitLine[] }[] {
  const stationLines = station.lines.map((i) => lines[i]);
  return [...new Set(stationLines.map((line) => line.mode))].map((mode) => ({
    label: MODE_LABELS[mode],
    lines: stationLines.filter((line) => line.mode === mode),
  }));
}

const WHITE = "#ffffff";

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const channel = parseInt(hex.slice(i, i + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function textColorOn(background: string): string {
  const contrastWith = (color: string) => {
    const [dark, light] = [luminance(color), luminance(background)].sort((a, b) => a - b);
    return (light + 0.05) / (dark + 0.05);
  };
  return contrastWith(MAP_COLORS.ink) >= contrastWith(WHITE) ? MAP_COLORS.ink : WHITE;
}

// How many lines a station needs for its name to be shown.
function linesToBeNamed(zoom: number): number {
  if (zoom < 13) return Infinity;
  return zoom < 14 ? 4 : 1;
}

// Rough size of a name on screen, next to its station.
const CHARACTER_WIDTH = 6.5;
const NAME_HEIGHT = 15;

// The stations to name at this zoom, without any name covering another.
export function namedStations<T extends { name: string; lines: number[] }>(
  stations: T[],
  toPoint: (station: T) => { x: number; y: number },
  zoom: number
): T[] {
  const placed: { x: number; y: number; width: number }[] = [];
  return stations
    .filter((s) => s.lines.length >= linesToBeNamed(zoom))
    .sort((a, b) => b.lines.length - a.lines.length)
    .filter((station) => {
      const { x, y } = toPoint(station);
      const width = station.name.length * CHARACTER_WIDTH + 12;
      const isCovering = placed.some(
        (p) => x < p.x + p.width && p.x < x + width && Math.abs(y - p.y) < NAME_HEIGHT
      );
      if (!isCovering) placed.push({ x, y, width });
      return !isCovering;
    });
}
