import { getJson } from "./get-json";

// The national list of addresses, the other way round. See lib/suggestions.ts.
const GEOCODER = "https://data.geopf.fr/geocodage/reverse";

export type NearestAddress = {
  // As it is tested.
  address: string;
  lat: number;
  lon: number;
  // Of INSEE.
  townCode: string;
  // From the point that was given, in meters.
  distance: number;
};

export async function nearestAddress(lat: number, lon: number): Promise<NearestAddress | null> {
  const { features } = await getJson(GEOCODER, {
    lat: String(lat),
    lon: String(lon),
    index: "address",
    // At the centre of a town, the nearest is the town.
    type: "housenumber",
    limit: "1",
  });
  if (!features.length) return null;
  const [{ geometry, properties }] = features;
  const { name, postcode, city, citycode, distance } = properties;
  return {
    address: `${name}, ${postcode} ${city}, France`,
    lat: geometry.coordinates[1],
    lon: geometry.coordinates[0],
    townCode: citycode,
    distance,
  };
}
