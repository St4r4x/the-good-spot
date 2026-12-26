// Builds public/transit-idf.json: the rail lines and stations of
// Île-de-France drawn on the map. Run it again when a line opens:
//   node scripts/build-transit.mjs
//
// Source: Île-de-France Mobilités open data, Licence Ouverte 2.0 (Etalab).
import { simplify, lineString } from "@turf/turf";
import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const EXPORTS = "https://data.iledefrance-mobilites.fr/api/explore/v2.1/catalog/datasets";
const OUTPUT = fileURLToPath(new URL("../public/transit-idf.json", import.meta.url));

// TER are left out (they mostly run outside the region), like shuttles and the
// funicular.
const MODES = {
  METRO: "metro",
  RER: "rer",
  TRAIN: "train",
  TRAMWAY: "tram",
  CABLE: "cable",
};
const MODE_ORDER = Object.values(MODES);
// Around 5 m: a few pixels at street level.
const TOLERANCE_DEG = 0.00005;

const round = (n) => Math.round(n * 1e5) / 1e5;
const mean = (values) => round(values.reduce((a, b) => a + b, 0) / values.length);

function mostFrequent(values) {
  const counts = new Map();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0][0];
}

// "METRO 3bis" -> "3bis", "TRAM 3a" -> "T3a", "CABLE 1" -> "C1", "RER A" -> "A"
function lineName({ res_com, mode }) {
  const prefix = { TRAMWAY: "T", CABLE: "C" }[mode] ?? "";
  return prefix + res_com.replace(/^\S+\s/, "");
}

export function buildTransit(traces, stops) {
  const groups = new Map();
  for (const { properties: p, geometry } of traces.features) {
    if (p.idf !== 1 || !(p.mode in MODES)) continue;
    const line = groups.get(p.res_com) ?? {
      name: lineName(p),
      mode: MODES[p.mode],
      colors: [],
      paths: [],
    };
    groups.set(p.res_com, line);
    if (p.colourweb_hexa) line.colors.push(p.colourweb_hexa);
    const paths = geometry.type === "LineString" ? [geometry.coordinates] : geometry.coordinates;
    for (const path of paths) {
      const simplified = simplify(lineString(path), { tolerance: TOLERANCE_DEG, highQuality: true });
      // Latitude first, as Leaflet wants it.
      line.paths.push(simplified.geometry.coordinates.map(([lon, lat]) => [round(lat), round(lon)]));
    }
  }

  const order = (line) => MODE_ORDER.indexOf(line.mode);
  const sorted = [...groups].sort(
    ([, a], [, b]) =>
      order(a) - order(b) || a.name.localeCompare(b.name, "fr", { numeric: true })
  );
  const position = new Map(sorted.map(([id], i) => [id, i]));

  // One stop per line in the source: grouped by station.
  const stations = new Map();
  for (const { properties: p } of stops.features) {
    if (!position.has(p.res_com)) continue;
    const station = stations.get(p.id_ref_zdc) ?? {
      name: p.nom_zdc,
      lats: [],
      lons: [],
      lines: new Set(),
    };
    stations.set(p.id_ref_zdc, station);
    station.lats.push(p.geo_point_2d.lat);
    station.lons.push(p.geo_point_2d.lon);
    station.lines.add(position.get(p.res_com));
  }

  return {
    lines: sorted.map(([, { name, mode, colors, paths }]) => ({
      name,
      mode,
      color: `#${mostFrequent(colors)}`,
      paths,
    })),
    // `lines` holds positions in the list above.
    stations: [...stations.values()].map(({ name, lats, lons, lines }) => ({
      name,
      lat: mean(lats),
      lon: mean(lons),
      lines: [...lines].sort((a, b) => a - b),
    })),
  };
}

async function download(dataset) {
  const response = await fetch(`${EXPORTS}/${dataset}/exports/geojson`);
  if (!response.ok) throw new Error(`${dataset}: HTTP ${response.status}`);
  return response.json();
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [traces, stops] = await Promise.all([
    download("traces-du-reseau-ferre-idf"),
    download("emplacement-des-gares-idf"),
  ]);
  const transit = buildTransit(traces, stops);
  await writeFile(OUTPUT, JSON.stringify(transit) + "\n");
  console.log(`${transit.lines.length} lines, ${transit.stations.length} stations`);
}
