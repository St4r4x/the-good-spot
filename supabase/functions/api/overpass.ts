import type { Place, PoiGroup } from "./dedupe.ts";
import { jsonOf, request } from "./http.ts";
import type { Bbox } from "./tiles.ts";

const API_URL = "https://overpass-api.de/api/interpreter";
const HEADERS = { "User-Agent": "the-good-spot/2.0.0 (+https://github.com/St4r4x/the-good-spot)" };

// Without a value, any value will do.
const TAGS: Record<PoiGroup, [key: string, value?: string][]> = {
  education: [["amenity", "school"], ["amenity", "kindergarten"]],
  sport: [["leisure", "fitness_centre"], ["leisure", "pitch"], ["leisure", "sports_centre"]],
  commerce: [["shop", "supermarket"], ["shop", "convenience"]],
  health: [["amenity", "hospital"], ["amenity", "clinic"], ["amenity", "pharmacy"]],
  parks: [["leisure", "park"], ["leisure", "playground"]],
  catering: [["amenity", "restaurant"], ["amenity", "cafe"], ["amenity", "bar"]],
  public_transport: [["public_transport"]],
  culture: [["tourism", "museum"], ["amenity", "cinema"], ["tourism", "attraction"]],
};

function queryFor([lon1, lat1, lon2, lat2]: Bbox, groups: PoiGroup[]): string {
  const area = [lat1, lon1, lat2, lon2];
  const filters = groups.flatMap((group) => {
    // Large parks and campuses are relations. In public transport, relations only group
    // stops that are already in the results.
    const elements = group === "public_transport" ? "nw" : "nwr";
    return TAGS[group].map(([key, value]) =>
      `${elements}[${value ? `"${key}"="${value}"` : `"${key}"`}](${area});`
    );
  });
  return `[out:json][timeout:25];(${filters.join("")});out center;`;
}

type Element = {
  type: string;
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
};

function groupOf(tags: Record<string, string>): PoiGroup | undefined {
  const groups = Object.keys(TAGS) as PoiGroup[];
  return groups.find((group) =>
    TAGS[group].some(([key, value]) => value ? tags[key] === value : key in tags)
  );
}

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
    const group = groupOf(tags);
    if (!group || lat === undefined || lon === undefined) return [];
    return [{
      lat,
      lon,
      name: tags.name ?? null,
      group,
      source: "overpass" as const,
      osm_id: id,
      osm_type: type,
      sport: tags.sport ?? null,
    }];
  });
}
