import type { Place } from "./dedupe.ts";
import { GROUPS, groupsOfTags, type PoiGroup } from "./groups.ts";
import { jsonOf, request } from "./http.ts";
import type { Bbox } from "./tiles.ts";

const API_URL = "https://overpass-api.de/api/interpreter";
const HEADERS = { "User-Agent": "the-good-spot/2.1.0 (+https://github.com/St4r4x/the-good-spot)" };

function queryFor([lon1, lat1, lon2, lat2]: Bbox, groups: PoiGroup[]): string {
  const area = [lat1, lon1, lat2, lon2];
  const parts = groups.flatMap((group) => {
    // Large parks and campuses are relations. In public transport, relations only group
    // stops that are already in the results.
    const elements = group === "public_transport" ? "nw" : "nwr";
    return GROUPS[group].tags.map(([key, value, filters = ""]) =>
      `${elements}[${value ? `"${key}"="${value}"` : `"${key}"`}]${filters}(${area});`
    );
  });
  return `[out:json][timeout:25];(${[...new Set(parts)].join("")});out center;`;
}

type Element = {
  type: string;
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
};

// Null when OpenStreetMap did not answer, as opposed to finding nothing.
export async function fetchPlaces(bbox: Bbox, groups: PoiGroup[]): Promise<Place[] | null> {
  let elements: Element[];
  try {
    const body = new URLSearchParams({ data: queryFor(bbox, groups) });
    ({ elements } = await jsonOf(
      await request(API_URL, { method: "POST", body, headers: HEADERS }),
    ));
    if (!Array.isArray(elements)) return null;
  } catch (error) {
    console.warn(`No answer from OpenStreetMap: ${(error as Error).message}`);
    return null;
  }
  return elements.flatMap((element) => {
    const { type, id, tags = {} } = element;
    const { lat, lon } = element.center ?? element;
    if (lat === undefined || lon === undefined) return [];
    return groupsOfTags(tags, groups).map((group) => ({
      lat,
      lon,
      name: tags.name ?? null,
      group,
      source: "overpass" as const,
      osm_id: id,
      osm_type: type,
      sport: tags.sport ?? null,
    }));
  });
}
