import * as turf from "@turf/turf";
import { ADDRESS_PARTS } from "./address";
import type { Home } from "./housing";
import { loadPlacesFile } from "./places";
import { metersBetween } from "./pois";
import { streetKey, townKey } from "./street";

export type PrimaryLevel = "maternelle" | "elementaire";
export type SchoolLevel = PrimaryLevel | "college";

export type ExamResult = {
  exam: string;
  year: number;
  // Out of 100.
  rate: number;
  // Points above what its pupils would get elsewhere, according to the ministry.
  added?: number;
};

// Written by scripts/schools.mjs. What is not known is left out.
export type School = {
  name: string;
  lat: number;
  lon: number;
  type: string;
  address?: string;
  town: string;
  phone?: string;
  web?: string;
  canteen?: true;
  priority?: string;
  // [pupils in a class, average of the department]
  classSizes?: Partial<Record<PrimaryLevel, [number, number]>>;
  // [index of this school, average of those like it in France]
  social?: [number, number];
  results?: ExamResult[];
};

export type KnownSchool = School & { id: string };

type Range = [id: string, from: number, to: number, side: "P" | "I" | "PI"];
type Sectors = {
  colleges: Record<string, Record<string, string | Range[]>>;
  primary: {
    level: PrimaryLevel;
    town: string;
    year?: string;
    schools: string[];
    name?: string;
    polygons: [number, number][][][];
  }[];
};

export const DEPARTMENTS = ["75", "77", "78", "91", "92", "93", "94", "95"];

const loadSchools = (department: string) =>
  loadPlacesFile<Record<string, School>>(`schools-${department}`);

// Null when nothing is known about it.
export async function schoolSheet(id: string): Promise<KnownSchool | null> {
  const schools = await loadSchools(String(Number(id.slice(0, 3))));
  return schools[id] ? { ...schools[id], id } : null;
}

type AddressParts = { number: number | null; street: string; town: string; department: string };

// "3 bis Rue Cler, 75007 Paris, France". Null without a street or a postcode: the point is
// then somewhere in the town.
export function parseAddress(address: string): AddressParts | null {
  const [, before, postcode, name] = address.match(ADDRESS_PARTS) ?? [];
  const last = before?.split(",").at(-1)?.replace(/\(.*?\)/g, "").trim();
  if (!last) return null;
  const [, number, street] = last.match(/^(\d+)\s*(?:bis|ter|quater|[a-z])?\s+(.+)$/i) ?? [];
  return {
    number: number ? Number(number) : null,
    street: street ?? last,
    // Its postcode tells the arrondissement, and 75116 is the 16th too.
    town: postcode.startsWith("75") ? `paris ${Number(postcode.slice(3))}` : townKey(name),
    department: postcode.slice(0, 2),
  };
}

export type SectorAnswer = {
  // "nearest": the one of the sector is not known, this is the nearest public school of the
  // town.
  kind: "sector" | "nearest";
  // Any of them, the nearest first.
  schools: (KnownSchool & { meters: number })[];
  // What the town calls the sector, when it does not tell which school it is for.
  name?: string;
  year?: string;
};

// Areas leave out the streets, where some addresses are.
const STREET_METERS = 100;

function areaAt(point: [number, number], areas: Sectors["primary"]) {
  const [west, south, east, north] = turf.bbox(
    turf.circle(point, STREET_METERS, { units: "meters", steps: 8 })
  );
  let best: { area: Sectors["primary"][number]; meters: number } | null = null;
  for (const area of areas) {
    for (const polygon of area.polygons) {
      // Paris has thousands of them, one for each block.
      const [minLon, minLat, maxLon, maxLat] = turf.bbox(turf.lineString(polygon[0]));
      if (minLon > east || maxLon < west || minLat > north || maxLat < south) continue;
      const shape = turf.polygon(polygon);
      if (turf.booleanPointInPolygon(point, shape)) return area;
      const meters = turf.pointToPolygonDistance(point, shape, { units: "meters" });
      if (meters <= (best?.meters ?? STREET_METERS)) best = { area, meters };
    }
  }
  return best?.area ?? null;
}

function collegesOf({ number, street, town }: AddressParts, { colleges }: Sectors): string[] {
  const streets = colleges[town] ?? {};
  const found = streets[""] ?? streets[streetKey(street)] ?? [];
  if (typeof found === "string") return [found];
  const isFor = ([, from, to, side]: Range) =>
    number === null ||
    (number >= from && number <= to && (side === "PI" || (side === "P") === (number % 2 === 0)));
  return [...new Set(found.filter(isFor).map(([id]) => id))];
}

const PUBLIC_TYPES: Record<SchoolLevel, string[]> = {
  maternelle: ["École maternelle publique", "École primaire publique"],
  elementaire: ["École élémentaire publique", "École primaire publique"],
  college: ["Collège public"],
};

export type HomeSchools = Record<SchoolLevel, SectorAnswer>;

// The public schools that an address belongs to. Null where it is not known: outside of
// Île-de-France, or without a street.
export async function schoolsOf(home: Home): Promise<HomeSchools | null> {
  const address = parseAddress(home.resolvedAddress);
  if (!address || !DEPARTMENTS.includes(address.department)) return null;
  const [schools, sectors] = await Promise.all([
    loadSchools(address.department),
    loadPlacesFile<Sectors>(`sectors-${address.department}`),
  ]);
  const point: [number, number] = [home.lon, home.lat];

  const withDistance = (ids: string[]) =>
    ids
      .filter((id) => schools[id])
      .map((id) => {
        const { lat, lon } = schools[id];
        return { ...schools[id], id, meters: metersBetween(point, [lon, lat]) };
      })
      .sort((a, b) => a.meters - b.meters);

  function nearest(level: SchoolLevel): SectorAnswer {
    const ids = Object.keys(schools).filter(
      (id) =>
        PUBLIC_TYPES[level].includes(schools[id].type) && townKey(schools[id].town) === address!.town
    );
    return { kind: "nearest", schools: withDistance(ids).slice(0, 1) };
  }

  function primary(level: PrimaryLevel): SectorAnswer {
    // Paris is one town here.
    const town = address!.town.replace(/^paris \d+$/, "paris");
    const areas = sectors.primary.filter((a) => a.level === level && townKey(a.town) === town);
    const area = areaAt(point, areas);
    if (!area) return nearest(level);
    const { name, year } = area;
    return area.schools.length
      ? { kind: "sector", schools: withDistance(area.schools), year }
      : { ...nearest(level), name, year };
  }

  const colleges = withDistance(collegesOf(address, sectors));
  return {
    maternelle: primary("maternelle"),
    elementaire: primary("elementaire"),
    college: colleges.length ? { kind: "sector", schools: colleges } : nearest("college"),
  };
}

const decimal = (n: number) => n.toLocaleString("fr-FR", { maximumFractionDigits: 1 });

function resultLabel({ exam, year, rate, added }: ExamResult): string {
  const label = `${exam} ${year} : ${decimal(rate)} % de réussite`;
  if (added === undefined) return label;
  if (added === 0) return `${label}, le résultat attendu pour ses élèves`;
  const points = `${decimal(Math.abs(added))} point${Math.abs(added) >= 2 ? "s" : ""}`;
  return `${label}, ${points} ${added < 0 ? "sous le" : "au-dessus du"} résultat attendu pour ses élèves`;
}

export function classSizeLabel({ classSizes = {} }: School, level?: PrimaryLevel): string | null {
  const maternelle = level === "elementaire" ? undefined : classSizes.maternelle;
  const elementaire = level === "maternelle" ? undefined : classSizes.elementaire;
  if (maternelle && elementaire) {
    return `${decimal(maternelle[0])} élèves par classe en maternelle, ${decimal(elementaire[0])} en élémentaire`;
  }
  const size = maternelle ?? elementaire;
  return size ? `${decimal(size[0])} élèves par classe` : null;
}

export function priorityLabel({ priority }: School): string | null {
  return priority ? `Éducation prioritaire (${priority})` : null;
}

export const resultLabels = ({ results = [] }: School) => results.map(resultLabel);

// In short, for a list.
export function schoolFacts(school: School, level?: PrimaryLevel): string[] {
  return [classSizeLabel(school, level), ...resultLabels(school), priorityLabel(school)].filter(
    (fact) => fact !== null
  );
}

// Nothing is sent to Google before the link is followed.
export function reviewsUrl({ name, address, town }: Pick<School, "name" | "address" | "town">): string {
  const query = [name, address, town].filter(Boolean).join(", ");
  return `https://www.google.com/maps/search/?${new URLSearchParams({ api: "1", query })}`;
}
