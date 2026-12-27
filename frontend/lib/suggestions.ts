import type { LucideIcon } from "lucide-react";

// The national list of addresses, from the browser: it costs nothing and has no daily limit.
const GEOCODER = "https://data.geopf.fr/geocodage/search";
const PARIS = { lat: "48.8566", lon: "2.3522" };
// It refuses fewer.
export const MIN_LETTERS = 3;

export type Suggestion = {
  name: string;
  // What tells it from another one of the same name.
  detail: string;
  // What is written in the field once chosen.
  text: string;
  lat: number;
  lon: number;
  // How to call it, for a place that has a name.
  label?: string;
  Icon?: LucideIcon;
};

type Feature = {
  geometry: { coordinates: [number, number] };
  properties: { type: string; name: string; postcode: string; city: string };
};

const NUMBER = /^\d{1,4}(?:\s?(?:bis|ter|quater|[a-d]))?(?=[\s,])/i;

// Enough to know which town it is in.
export const hasPostcode = (address: string) => /\b\d{5}\b/.test(address);

export async function suggestAddresses(query: string, signal?: AbortSignal): Promise<Suggestion[]> {
  const q = query.trim();
  if (q.length < MIN_LETTERS) return [];
  const params = new URLSearchParams({ q, index: "address", autocomplete: "1", limit: "5", ...PARIS });
  const response = await fetch(`${GEOCODER}?${params}`, { signal });
  if (!response.ok) throw new Error(`${GEOCODER}: HTTP ${response.status}`);
  const { features } = (await response.json()) as { features: Feature[] };
  const [number] = q.match(NUMBER) ?? [];
  return features.map(({ geometry, properties: { type, name: known, postcode, city } }) => {
    const [lon, lat] = geometry.coordinates;
    const town = `${postcode} ${city}`;
    // Not every number is in the list: the one that was typed is not lost.
    const name = type === "street" && number ? `${number} ${known}` : known;
    return { name, detail: town, text: type === "municipality" ? town : `${name}, ${town}`, lat, lon };
  });
}

// "Rue de la Convention" is in several towns: one is chosen, when some can be offered.
export async function addressProblem(address: string): Promise<string | null> {
  if (hasPostcode(address)) return null;
  const isListed = await suggestAddresses(address).then(
    (found) => found.length > 0,
    () => false
  );
  return isListed ? "Choisissez dans la liste, ou ajoutez le code postal." : null;
}
