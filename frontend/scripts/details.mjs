// What the popup of a place shows. Used by build-places.mjs, overture.mjs and schools.mjs.
import { openingHours } from "./hours.mjs";

// Without the fields that are not known.
export const clean = (object) =>
  Object.fromEntries(Object.entries(object).filter(([, value]) => value !== undefined));

// Contacts are written by hand, in many ways: undefined when they cannot be used.

// Sometimes several are given.
const firstOf = (text, separator) => (text ?? "").split(separator)[0].trim();

// "+33 (0)1.02.03.04.05" as "01 02 03 04 05".
export function phoneOf(text) {
  const digits = firstOf(text, /[;,/]/)
    .replace(/\(0\)/, "")
    .replace(/[^\d+]/g, "")
    .replace(/^(?:\+|00)33/, "0")
    .replace(/^00/, "0");
  return /^0[1-9]\d{8}$/.test(digits) ? digits.match(/../g).join(" ") : undefined;
}

export function webOf(text) {
  const address = firstOf(text, /;| /);
  const url = URL.parse(/^[a-z]+:/i.test(address) ? address : `https://${address}`);
  return url && /^https?:$/.test(url.protocol) && url.hostname.includes(".") ? url.href : undefined;
}

// From its tags in OpenStreetMap.
export function detailsOf(tags) {
  const either = (name) => tags[`addr:${name}`] ?? tags[`contact:${name}`];
  const street = either("street");
  return clean({
    hours: openingHours(tags.opening_hours ?? "") ?? undefined,
    phone: phoneOf(tags.phone ?? tags["contact:phone"]),
    web: webOf(tags.website ?? tags["contact:website"]),
    address: street && [either("housenumber"), street].filter(Boolean).join(" "),
  });
}

// The rows of a type have their details in another file, by position: they are only loaded
// when a popup opens.
export const detailsFile = (type) => `details-${type}`;
export const positionOf = ([lat, lon]) => `${lat},${lon}`;
