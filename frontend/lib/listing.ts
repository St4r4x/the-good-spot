import type { Home, NewHousing } from "./housing";
import { NO_DETAILS, parseListingUrl } from "./housing-details";
import { metersBetween } from "./pois";

// What a listing says of a housing. Nothing else of it is kept.
export type Listing = {
  url: string;
  price: number | null;
  surface: number | null;
  isNew: boolean;
  town: string | null;
  // Null when it does not say where, or only roughly.
  place: ListingPlace | null;
};

// The address nearest to the point it gives.
export type ListingPlace = {
  address: string;
  lat: number;
  lon: number;
  // How far from there the housing can be. Null when it is that address.
  meters: number | null;
};

// Not an official service: it can stop at any time, and the address is asked for instead.
const LISTINGS = "https://www.bienici.com/realEstateAd.json";
const GEOCODER = "https://data.geopf.fr/geocodage/reverse";
const TIMEOUT = 10_000;

// Further, the schools and the shops around would be those of another district.
const MAX_METERS = 500;
// How far the nearest address can be from the disk where the housing is.
const MAX_GAP = 100;
// Within a building.
const SAME_ADDRESS_METERS = 15;

const LINK = /(?:https?:\/\/|www\.|\bbienici\.com\/)[^\s<>"]+/i;
const LISTING_PATH = /^\/annonce\/(?:.*\/)?([\w.~-]+)\/?$/;

const isBienIci = ({ hostname }: URL) => /^(www\.)?bienici\.com$/.test(hostname);

function listingId(link: string): string | null {
  const url = new URL(link);
  return (isBienIci(url) && url.pathname.match(LISTING_PATH)?.[1]) || null;
}

export const isReadable = (link: string) => listingId(link) !== null;

export function isSameListing(link: string, other: string | null): boolean {
  if (!other) return false;
  const id = listingId(link);
  return id === null ? link === other : id === listingId(other);
}

// The link in what was pasted, which can be a whole message. Null for an address.
export function findLink(text: string): string | null {
  const found = text.match(LINK)?.[0].replace(/[.,;:!?)\]'»]+$/, "");
  const link = found ? parseListingUrl(found) : null;
  if (!link || !isReadable(link)) return link;
  // The rest is only about how they came to it.
  return `https://www.bienici.com${new URL(link).pathname}`;
}

async function getJson(url: string, params: Record<string, string>) {
  const response = await fetch(`${url}?${new URLSearchParams(params)}`, {
    signal: AbortSignal.timeout(TIMEOUT),
  });
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return response.json();
}

type Blur = { type: string; radius?: number; position?: { lat: number; lon: number } };

// How far from its position it says the housing can be.
function blurMeters({ type, radius }: Blur): number {
  if (type === "exact") return 0;
  return type === "disk" && typeof radius === "number" ? radius : Infinity;
}

async function placeOf(blur: Blur | undefined): Promise<ListingPlace | null> {
  if (!blur?.position || blurMeters(blur) > MAX_METERS) return null;
  const { lat, lon } = blur.position;
  const { features } = await getJson(GEOCODER, {
    lat: String(lat),
    lon: String(lon),
    index: "address",
    limit: "1",
  });
  if (!features.length) return null;
  const [{ geometry, properties }] = features;
  const { type, name, postcode, city, distance } = properties;
  if (type !== "housenumber" || distance > blurMeters(blur) + MAX_GAP) return null;
  const meters = Math.max(blurMeters(blur), distance);
  return {
    address: `${name}, ${postcode} ${city}, France`,
    lat: geometry.coordinates[1],
    lon: geometry.coordinates[0],
    meters: meters <= SAME_ADDRESS_METERS ? null : Math.ceil(meters / 10) * 10,
  };
}

// Several flats sold together have two prices: the least and the most.
const numberOf = (value: unknown) => (typeof value === "number" && value > 0 ? value : null);

export async function readListing(url: string): Promise<Listing> {
  const ad = await getJson(LISTINGS, { id: listingId(url)! });
  const price = numberOf(ad.price);
  const surface = numberOf(ad.surfaceArea);
  return {
    url,
    price: price && Math.round(price),
    surface: surface && Math.round(surface * 10) / 10,
    isNew: ad.newProperty === true,
    town: ad.city ?? null,
    // The rest is worth keeping without it.
    place: await placeOf(ad.blurInfo).catch(() => null),
  };
}

// The server looks for the address again, and can take it for another one.
export const isNearPlace = ({ lat, lon }: Home, place: ListingPlace) =>
  metersBetween([lon, lat], [place.lon, place.lat]) <= MAX_GAP * 2 + (place.meters ?? 0);

// What was tested, with what its listing says of it.
export const withListing = (
  tested: NewHousing,
  { url, price, surface, isNew }: Listing,
  place: ListingPlace | null
): NewHousing => ({
  ...tested,
  details: { ...NO_DETAILS, listingUrl: url, price, surface },
  isNew,
  locationMeters: place && place.meters,
});

export const unreadListing = (url: string): Listing => ({
  url,
  price: null,
  surface: null,
  isNew: false,
  town: null,
  place: null,
});
