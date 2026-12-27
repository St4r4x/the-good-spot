"use client";

import { PlacePicker, type PlacingProps } from "@/components/place-picker";
import type { HomePlace } from "@/lib/home-place";
import { homeSummary, NO_DETAILS, priceText } from "@/lib/housing-details";
import { isReadable, type Listing } from "@/lib/listing";
import type { View } from "@/lib/view";

// What is known of it so far.
function Intro({ url, town, price, surface, isNew, place }: Listing) {
  const details = { ...NO_DETAILS, price, surface };
  const facts = [priceText(details), homeSummary(details, isNew)].filter(Boolean).join(", ");
  if (!isReadable(url)) {
    const site = new URL(url).hostname.replace(/^www\./, "");
    return <>Les annonces de {site} ne se lisent pas d&apos;ici. Montrez l&apos;endroit, le lien est gardé.</>;
  }
  if (!facts && !town) return <>L&apos;annonce n&apos;a pas pu être lue. Montrez l&apos;endroit, le lien est gardé.</>;
  return (
    <>
      L&apos;annonce dit : {facts}
      {facts && town && ", "}
      {town && <b className="text-foreground">{town}</b>}
      {place?.meters && `, à ${place.meters}\u00a0m\u00a0près`}.
    </>
  );
}

type ListingPlaceProps = PlacingProps & {
  parent: View;
  listing: Listing;
  // Why the place it gives was not enough, if it gives one.
  problem: string | null;
  onTest: (place: HomePlace) => Promise<string | null>;
};

const LABELS = {
  near: "Tester ici",
  exact: "Tester cette adresse",
  town: "Je n'en sais pas plus",
  busy: "Test…",
};

// Asked before the housing is tested, when its listing does not say it well enough.
export function ListingPlace({ parent, listing, problem, onTest, ...placing }: ListingPlaceProps) {
  const { town, postcode, place } = listing;
  return (
    <PlacePicker
      {...placing}
      parent={parent}
      parentLabel="Changer d'annonce"
      title="Où est ce logement ?"
      town={town ? { name: town, postcode } : null}
      isTownSaid
      start={place}
      startProblem={problem}
      labels={LABELS}
      onPick={onTest}
    >
      <Intro {...listing} />
    </PlacePicker>
  );
}
