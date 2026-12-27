import { getJson } from "./get-json";

// The national list of addresses, the other way round. See lib/suggestions.ts.
const GEOCODER = "https://data.geopf.fr/geocodage/reverse";

export type NearestAddress = {
  // As it is tested.
  address: string;
  // Otherwise only a street or a town is known there.
  isNumbered: boolean;
  lat: number;
  lon: number;
  // From the point that was given, in meters.
  distance: number;
};

export async function nearestAddress(lat: number, lon: number): Promise<NearestAddress | null> {
  const { features } = await getJson(GEOCODER, {
    lat: String(lat),
    lon: String(lon),
    index: "address",
    limit: "1",
  });
  if (!features.length) return null;
  const [{ geometry, properties }] = features;
  const { type, name, postcode, city, distance } = properties;
  return {
    address: `${name}, ${postcode} ${city}, France`,
    isNumbered: type === "housenumber",
    lat: geometry.coordinates[1],
    lon: geometry.coordinates[0],
    distance,
  };
}
