// Where some aids to buy a home are given in Île-de-France, for build-places.mjs: the zone of
// each town, and the districts near which a new flat can have a lower VAT.
//
// Sources: "Liste des communes selon le zonage ABC", Ministry of Housing, and "Périmètres des
// quartiers prioritaires de la politique de la ville", Région Île-de-France. Both under the
// Licence Ouverte 2.0.
import * as turf from "@turf/turf";
import { townKey } from "../lib/street.ts";
import { DEPARTMENTS } from "./schools.mjs";

const TOWNS = "https://www.data.gouv.fr/api/1/datasets/liste-des-communes-selon-le-zonage-abc/";
const DISTRICTS =
  "https://data.iledefrance.fr/api/explore/v2.1/catalog/datasets/qp-politiquedelaville-shp/exports/geojson";

const ZONES = ["Abis", "A", "B1", "B2", "C"];
// About 5 m, for a distance of 300 m.
const OUTLINE_DEGREES = 0.00005;

// By department, then by town.
export function zonesOf(csv) {
  const zones = {};
  for (const line of csv.replace(/^\ufeff/, "").split(/\r?\n/)) {
    const [, department, town, zone] = line.split(";");
    if (!DEPARTMENTS.includes(department)) continue;
    if (!ZONES.includes(zone)) throw new Error(`Zones: ${zone} for ${town}`);
    (zones[department] ??= {})[townKey(town)] = zone;
  }
  if (!zones["75"]) throw new Error("Zones: nothing found");
  return zones;
}

export function districtsOf(features) {
  return features.map(({ geometry, properties: { lib_qp: name, geo_point_2d: middle } }) => {
    // A few have no outline yet: most are about as wide.
    const outline = geometry ?? turf.circle([middle.lon, middle.lat], 0.3, { steps: 16 }).geometry;
    const simple = turf.truncate(turf.simplify(outline, { tolerance: OUTLINE_DEGREES }), { precision: 5 });
    return { name, polygons: simple.type === "Polygon" ? [simple.coordinates] : simple.coordinates };
  });
}

export const ZONE_FILES = ["zones", "districts"];

async function download(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return response;
}

// The content of ZONE_FILES.
/** @returns {Promise<Record<string, any>>} */
export async function zoneFiles() {
  const [{ resources }, { features }] = await Promise.all(
    [TOWNS, DISTRICTS].map(async (url) => (await download(url)).json())
  );
  const list = resources.find(({ format, title }) => format === "csv" && /ensemble des communes/i.test(title));
  if (!list) throw new Error("Zones: the list of the towns is gone");
  const csv = await (await download(list.url)).text();
  if (!features.length) throw new Error("Districts: nothing found");
  return { zones: zonesOf(csv), districts: districtsOf(features) };
}
