// The map cut into squares, each searched once.
const SIZE = 0.01;

export type Tile = [x: number, y: number];
export type Tiles = { x1: number; y1: number; x2: number; y2: number };
export type Bbox = [lon1: number, lat1: number, lon2: number, lat2: number];

// 0.01 has no exact binary value: 2.3 / 0.01 is 229.99999999999997, one tile too far.
const inTiles = (degrees: number) => Number((degrees / SIZE).toFixed(6));
const inDegrees = (tile: number) => Number((tile * SIZE).toFixed(6));

export function tileOf(lat: number, lon: number): Tile {
  return [Math.floor(inTiles(lon)), Math.floor(inTiles(lat))];
}

// First and last tiles, in each direction. An area that stops on a boundary does not
// touch the next tile.
export function tilesIn([lon1, lat1, lon2, lat2]: Bbox): Tiles {
  const [x1, y1] = tileOf(Math.min(lat1, lat2), Math.min(lon1, lon2));
  return {
    x1,
    y1,
    x2: Math.max(x1, Math.ceil(inTiles(Math.max(lon1, lon2))) - 1),
    y2: Math.max(y1, Math.ceil(inTiles(Math.max(lat1, lat2))) - 1),
  };
}

export function bboxOf(tiles: Tile[]): Bbox {
  const [xs, ys] = [tiles.map(([x]) => x), tiles.map(([, y]) => y)];
  const least = (values: number[]) => values.reduce((a, b) => Math.min(a, b));
  const most = (values: number[]) => values.reduce((a, b) => Math.max(a, b));
  return [
    inDegrees(least(xs)),
    inDegrees(least(ys)),
    inDegrees(most(xs) + 1),
    inDegrees(most(ys) + 1),
  ];
}
