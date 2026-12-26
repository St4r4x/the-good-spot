import type { TravelMode } from "./api";

export const RIDE_NAMES = {
  metro: "Métro",
  rer: "RER",
  train: "Train",
  tram: "Tram",
  bus: "Bus",
  coach: "Car",
  cable: "Câble",
  ferry: "Bateau",
  other: "Ligne",
} as const;

// An outline, in the encoding of Google. See `decodePath`.
export type Path = { points: string; precision: number };

export type Ride = {
  kind: keyof typeof RIDE_NAMES;
  line: string | null;
  // Six hexadecimal digits, without #.
  color: string | null;
  text_color: string | null;
  direction: string | null;
  from: string;
  to: string;
  minutes: number;
  // Between the previous step and the departure.
  wait_minutes: number;
  path?: Path | null;
};

// `to` is null for the last one, to the workplace.
type Walk = { kind: "walk"; minutes: number; to: string | null; path?: Path | null };

export type Step = Ride | Walk;

// As returned by the backend and saved in the database. Only public transport
// has steps and hours.
export type Itinerary = {
  mode: TravelMode;
  departure?: string;
  arrival?: string;
  transfers?: number;
  legs: Step[];
  // Of the whole trip, when it has no steps.
  path?: Path | null;
};

export function isRide(step: Step): step is Ride {
  return step.kind !== "walk";
}

// "08:05" → "8 h 05"
export function formatHour(time: string): string {
  const [hours, minutes] = time.split(":");
  return `${Number(hours)} h${minutes === "00" ? "" : ` ${minutes}`}`;
}

export function transfersLabel(count: number): string {
  if (count === 0) return "Direct";
  return `${count} correspondance${count > 1 ? "s" : ""}`;
}

// The colours of the line, when it has both: one alone could be unreadable.
export function lineColors({ color, text_color }: Ride) {
  const isColor = (value: string | null) => value !== null && /^[0-9a-f]{6}$/i.test(value);
  if (!isColor(color) || !isColor(text_color)) return undefined;
  return { backgroundColor: `#${color}`, color: `#${text_color}` };
}

// What to do at each step, next to the line or alone for a walk.
export function stepLabels({ legs }: Itinerary): string[] {
  return legs.map((step, i) => {
    if (isRide(step)) return step.direction ? `direction ${step.direction}` : "";
    if (step.to === null) return "Marche jusqu'au travail";
    const previous = legs[i - 1];
    const isChange = previous && isRide(previous) && previous.to === step.to;
    return isChange ? "Changement à pied" : `Marche jusqu'à ${step.to}`;
  });
}
