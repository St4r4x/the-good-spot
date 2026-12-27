import type { PolygonFeature } from "./geo";
import { getJson } from "./get-json";

// The national lists of towns and of their outlines. See lib/suggestions.ts.
const GEOCODER = "https://data.geopf.fr/geocodage/search";
const OUTLINES = "https://data.geopf.fr/wfs/ows";

// Paris, Lyon and Marseille are known by arrondissement.
export type Town = {
  // Of INSEE.
  code: string;
  name: string;
  // Its centre.
  lat: number;
  lon: number;
};

// With its outline, when it is known.
export type TownArea = { town: Town; outline: PolygonFeature | null };

const DISTRICT = / Arrondissement$/;
const DISTRICT_CODE = /^(751|6938|132)/;

// "Paris 14e Arrondissement" → "Paris 14e"
export const townName = (city: string) => city.replace(DISTRICT, "");

export async function findTown(name: string, postcode: string | null): Promise<Town | null> {
  const { features } = await getJson(GEOCODER, {
    q: name,
    ...(postcode && { postcode }),
    index: "address",
    type: "municipality",
    limit: "3",
  });
  type Feature = { geometry: { coordinates: [number, number] }; properties: { city: string; citycode: string } };
  // A postcode of Paris is for Paris too.
  const found: Feature | undefined =
    (postcode && features.find(({ properties }: Feature) => DISTRICT.test(properties.city))) || features[0];
  if (!found) return null;
  const { city, citycode } = found.properties;
  const [lon, lat] = found.geometry.coordinates;
  return { code: citycode, name: townName(city), lat, lon };
}

export async function townOutline({ code }: Town): Promise<PolygonFeature | null> {
  const layer = DISTRICT_CODE.test(code) ? "arrondissement_municipal" : "commune";
  const { features } = await getJson(OUTLINES, {
    service: "WFS",
    version: "2.0.0",
    request: "GetFeature",
    typenames: `ADMINEXPRESS-COG-CARTO.LATEST:${layer}`,
    propertyName: "geometrie",
    cql_filter: `code_insee='${code}'`,
    srsname: "CRS:84",
    outputFormat: "application/json",
  });
  return features[0] ?? null;
}

export async function findTownArea(name: string, postcode: string | null): Promise<TownArea | null> {
  const town = await findTown(name, postcode);
  // Only drawn, and to know which stations are near.
  return town && { town, outline: await townOutline(town).catch(() => null) };
}

// `code` is where an address is. Without a postcode, a town can be the whole of Paris.
export const isInTown = (code: string, town: Town) =>
  code === town.code || (town.code === "75056" && code.startsWith("751"));

// The article of a name goes with what is before it.
function join(name: string, before: string, withLe: string, withLes: string): string {
  if (name.startsWith("Le ")) return `${withLe} ${name.slice(3)}`;
  if (name.startsWith("Les ")) return `${withLes} ${name.slice(4)}`;
  return `${before}${name}`;
}

export const inTown = (name: string) => join(name, "à ", "au", "aux");
export const ofTown = (name: string) =>
  join(name, /^[aeiouyhàâéèêëîïôû]/i.test(name) ? "d'" : "de ", "du", "des");
