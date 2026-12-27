import * as turf from "@turf/turf";

export type PolygonFeature = GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon>;

export function computeIntersection(
  polygon1: PolygonFeature,
  polygon2: PolygonFeature
): PolygonFeature | null {
  return turf.intersect(turf.featureCollection([polygon1, polygon2])) ?? null;
}

// What is only in the first polygon. Null when the second one covers it all.
export function computeDifference(
  polygon1: PolygonFeature,
  polygon2: PolygonFeature
): PolygonFeature | null {
  return turf.difference(turf.featureCollection([polygon1, polygon2]));
}

export function computeUnion(polygons: PolygonFeature[]): PolygonFeature {
  if (polygons.length === 1) return polygons[0];
  return turf.union(turf.featureCollection(polygons)) ?? polygons[0];
}

export function centreOf(polygon: PolygonFeature): { lat: number; lon: number } {
  const [lon, lat] = turf.centerOfMass(polygon).geometry.coordinates;
  return { lat, lon };
}

export function isPointInPolygon(
  point: [number, number],
  polygon: PolygonFeature
): boolean {
  return turf.booleanPointInPolygon(point, polygon);
}
