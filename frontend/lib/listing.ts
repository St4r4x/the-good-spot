import { getJson } from "./get-json";
import { placeNear, type HomePlace } from "./home-place";
import { MAX_METERS, type NewHousing } from "./housing";
import { NO_DETAILS, parseListingUrl } from "./housing-details";

// What a listing says of a housing. Nothing else of it is kept.
export type Listing = {
  url: string;
  price: number | null;
  surface: number | null;
  isNew: boolean;
  town: string | null;
  postcode: string | null;
  // The address nearest to the point it gives. Null when it does not say where, or only roughly.
  place: HomePlace | null;
};

// Not an official service: it can stop at any time, and they are asked where it is instead.
const LISTINGS = "https://www.bienici.com/realEstateAd.json";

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

type Blur = { type: string; radius?: number; position?: { lat: number; lon: number } };

// How far from its position it says the housing can be.
function blurMeters({ type, radius }: Blur): number {
  if (type === "exact") return 0;
  return type === "disk" && typeof radius === "number" ? radius : Infinity;
}

async function placeOf(blur: Blur | undefined): Promise<HomePlace | null> {
  if (!blur?.position || blurMeters(blur) > MAX_METERS) return null;
  return placeNear(blur.position, blurMeters(blur));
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
    postcode: ad.postalCode ?? null,
    // The rest is worth keeping without it.
    place: await placeOf(ad.blurInfo).catch(() => null),
  };
}

// What was tested, with what its listing says of it.
export const withListing = (
  tested: NewHousing,
  { url, price, surface, isNew }: Listing
): NewHousing => ({ ...tested, details: { ...NO_DETAILS, listingUrl: url, price, surface }, isNew });

export const unreadListing = (url: string): Listing => ({
  url,
  price: null,
  surface: null,
  isNew: false,
  town: null,
  postcode: null,
  place: null,
});
