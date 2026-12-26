import type { Poi, PoiGroup } from "./api";
import { loadPlacesFile } from "./places";

// Written by scripts/build-places.mjs. What is not known is left out.
export type PlaceDetails = {
  // For each group of days: "Lun – sam", "8 h – 20 h".
  hours?: [days: string, times: string][];
  phone?: string;
  web?: string;
  address?: string;
};

// Schools have their own sheets, in lib/schools.ts.
const WITHOUT_DETAILS: PoiGroup[] = ["school", "public_transport"];

// Empty when nothing is known about it.
export async function placeDetails({ group, lat, lon }: Poi): Promise<PlaceDetails> {
  if (WITHOUT_DETAILS.includes(group)) return {};
  const places = await loadPlacesFile<Record<string, PlaceDetails>>(`details-${group}`).catch(
    () => null
  );
  return places?.[`${lat},${lon}`] ?? {};
}

const SEARCH_URL = "https://www.google.com/maps/search/";

// Nothing is sent to Google before the link is followed.
export function mapsLink(
  { name, group, lat, lon }: Poi,
  address?: string
): { label: string; url: string } | null {
  if (group === "public_transport") return null;
  if (!name) {
    const query = new URLSearchParams({ api: "1", query: `${lat},${lon}` });
    return { label: "Voir sur Google Maps", url: `${SEARCH_URL}?${query}` };
  }
  // Many shops have the same name: the search is made around this one.
  const words = encodeURIComponent([name, address].filter(Boolean).join(", "));
  return { label: "Avis et photos", url: `${SEARCH_URL}${words}/@${lat},${lon},17z` };
}
