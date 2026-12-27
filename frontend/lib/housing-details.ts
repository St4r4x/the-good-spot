export const HOUSING_STATUS_LABELS = {
  to_contact: "À contacter",
  visit_planned: "Visite prévue",
  visited: "Visité",
  applied: "Dossier déposé",
  rejected: "Écarté",
} as const;

export type HousingStatus = keyof typeof HOUSING_STATUS_LABELS;

export type HousingDetails = {
  status: HousingStatus | null;
  price: number | null;
  surface: number | null;
  listingUrl: string | null;
  notes: string | null;
};

// What the form fields hold.
export type HousingDetailsForm = Record<keyof HousingDetails, string>;

export const NO_DETAILS: HousingDetails = {
  status: null,
  price: null,
  surface: null,
  listingUrl: null,
  notes: null,
};

const STEPS = ["to_contact", "visit_planned", "visited", "applied"] as const;

type NextStep = { status: HousingStatus | null; label: string };

// Null once the application is sent. A rejected one starts again.
export function nextStep(status: HousingStatus | null): NextStep | null {
  if (status === "rejected") return { status: null, label: "Reprendre" };
  const next = STEPS.at(status === null ? 0 : STEPS.indexOf(status) + 1);
  return next ? { status: next, label: HOUSING_STATUS_LABELS[next] } : null;
}

// Same limits as the constraints of migration 0003.
export const MAX_NOTES_LENGTH = 5000;
const MAX_URL_LENGTH = 2000;
const MAX_PRICE = 1_000_000_000;
const MAX_SURFACE = 100_000;

// Apart from the rest, to be compared from one housing to the next.
export function priceText({ price }: HousingDetails, isRented = false): string | null {
  if (price === null) return null;
  return `${price.toLocaleString("fr-FR")}\u00a0€${isRented ? " par mois" : ""}`;
}

export function homeSummary({ surface }: HousingDetails, isNew: boolean, town?: string | null): string {
  return [
    town,
    surface !== null && `${surface.toLocaleString("fr-FR")}\u00a0m²`,
    isNew && "Neuf",
  ]
    .filter(Boolean)
    .join(" · ");
}

export function detailsToForm(details: HousingDetails): HousingDetailsForm {
  return {
    status: details.status ?? "",
    price: details.price?.toLocaleString("fr-FR") ?? "",
    surface: details.surface?.toString().replace(".", ",") ?? "",
    listingUrl: details.listingUrl ?? "",
    notes: details.notes ?? "",
  };
}

// The link ends up in an href, where a "javascript:" URL would run code: only
// http(s) goes through. Returns null for anything else.
export function parseListingUrl(input: string): string | null {
  const text = input.trim();
  // No dot in the scheme, so that "www.a.fr:8080" is not taken for one.
  const hasScheme = /^[a-z][a-z0-9+-]*:/i.test(text);
  try {
    const url = new URL(hasScheme ? text : `https://${text}`);
    const isWebLink =
      (url.protocol === "https:" || url.protocol === "http:") &&
      url.hostname.includes(".") &&
      !url.username;
    return isWebLink && url.href.length <= MAX_URL_LENGTH ? url.href : null;
  } catch {
    return null;
  }
}

function parseNumber(input: string): number {
  return Number(input.replace(/\s/g, "").replace(",", "."));
}

export function parseDetailsForm(
  form: HousingDetailsForm
): { details: HousingDetails } | { error: string } {
  const details: HousingDetails = {
    ...NO_DETAILS,
    status: (form.status as HousingStatus) || null,
    notes: form.notes.trim() || null,
  };
  if (form.price.trim()) {
    details.price = parseNumber(form.price);
    if (!Number.isInteger(details.price) || details.price < 0 || details.price > MAX_PRICE) {
      return { error: "Le montant doit être un nombre entier d'euros, par exemple 350000." };
    }
  }
  if (form.surface.trim()) {
    details.surface = Math.round(parseNumber(form.surface) * 10) / 10;
    if (!(details.surface > 0 && details.surface <= MAX_SURFACE)) {
      return { error: "La surface doit être un nombre de m², par exemple 48,5." };
    }
  }
  if (form.listingUrl.trim()) {
    details.listingUrl = parseListingUrl(form.listingUrl);
    if (!details.listingUrl) {
      return { error: "Le lien de l'annonce n'est pas une adresse web valide." };
    }
  }
  return { details };
}
