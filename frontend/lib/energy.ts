import type { Home } from "./housing";
import { metersBetween } from "./pois";
import { parseAddress } from "./schools";

const GEOCODER = "https://data.geopf.fr/geocodage/search";
// Every label made since July 2021 for a housing that was already built.
const LABELS = "https://data.ademe.fr/data-fair/api/v1/datasets/dpe03existant/lines";

export const LETTERS = ["A", "B", "C", "D", "E", "F", "G"] as const;

export type EnergyLabel = {
  letter: (typeof LETTERS)[number];
  // In m².
  surface: number;
  floor: number | null;
  // YYYY-MM.
  date: string;
  // In euros, as estimated for the label.
  yearlyCost: number | null;
};

type Row = {
  type_batiment: string;
  etiquette_dpe?: EnergyLabel["letter"];
  surface_habitable_logement?: number;
  numero_etage_appartement?: number;
  date_etablissement_dpe: string;
  cout_total_5_usages?: number;
};

const FIELDS: (keyof Row)[] = [
  "type_batiment",
  "etiquette_dpe",
  "surface_habitable_logement",
  "numero_etage_appartement",
  "date_etablissement_dpe",
  "cout_total_5_usages",
];

// The two services do not put an address at exactly the same point.
const SAME_ADDRESS_METERS = 200;

async function getJson(url: string, params: Record<string, string>) {
  const response = await fetch(`${url}?${new URLSearchParams(params)}`);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return response.json();
}

// The number of an address in the national list. Null for a street or a town.
async function addressId({ lat, lon, resolvedAddress }: Home): Promise<string | null> {
  if (!parseAddress(resolvedAddress)?.number) return null;
  const { features } = await getJson(GEOCODER, { q: resolvedAddress, index: "address", limit: "1" });
  if (!features.length) return null;
  const [{ geometry, properties }] = features;
  const isHere =
    properties.type === "housenumber" &&
    metersBetween([lon, lat], geometry.coordinates) <= SAME_ADDRESS_METERS;
  return isHere ? properties.id : null;
}

// The labels of the flats of an address. Null when it has no number.
export async function energyLabels(home: Home): Promise<EnergyLabel[] | null> {
  const id = await addressId(home);
  if (!id) return null;
  const { results } = await getJson(LABELS, {
    identifiant_ban_eq: id,
    select: FIELDS.join(),
    size: "1000",
  });
  return (results as Row[]).flatMap((row) =>
    row.type_batiment === "appartement" && row.etiquette_dpe && row.surface_habitable_logement
      ? [
          {
            letter: row.etiquette_dpe,
            surface: row.surface_habitable_logement,
            // 0 is also what is written when it is not known.
            floor: row.numero_etage_appartement || null,
            date: row.date_etablissement_dpe.slice(0, 7),
            yearlyCost: row.cout_total_5_usages ? Math.round(row.cout_total_5_usages / 10) * 10 : null,
          },
        ]
      : []
  );
}

// A listing and a label seldom give exactly the same surface.
const SAME_SURFACE = 1.5;

export function labelsOfSize(labels: EnergyLabel[], surface: number): EnergyLabel[] {
  const gap = (label: EnergyLabel) => Math.abs(label.surface - surface);
  return labels.filter((label) => gap(label) <= SAME_SURFACE).sort((a, b) => gap(a) - gap(b));
}

// In a few words. Null when there is none, or as many of several.
export function mostCommonLabel(labels: EnergyLabel[]): string | null {
  if (labels.length === 1) return `Seule étiquette énergie connue ici : ${labels[0].letter}`;
  const counts = LETTERS.map((letter) => labels.filter((label) => label.letter === letter).length);
  const most = Math.max(...counts);
  const letters = LETTERS.filter((_, i) => most > 0 && counts[i] === most);
  if (letters.length === 1) return `Étiquette énergie la plus courante ici : ${letters[0]}`;
  if (letters.length === 2) return `Étiquettes énergie les plus courantes ici : ${letters.join(" et ")}`;
  return null;
}

// "1 C, 2 D".
export function countLabels(labels: EnergyLabel[]): string {
  return LETTERS.map((letter) => [labels.filter((label) => label.letter === letter).length, letter] as const)
    .filter(([count]) => count > 0)
    .map(([count, letter]) => `${count} ${letter}`)
    .join(", ");
}
