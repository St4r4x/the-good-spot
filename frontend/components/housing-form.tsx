"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { homeSummary, NO_DETAILS, priceText } from "@/lib/housing-details";
import { findLink, isReadable, readListing, unreadListing, type Listing } from "@/lib/listing";
import { takeShared } from "@/lib/shared-listing";
import { useFocus } from "@/lib/use-focus";
import { useMedia } from "@/lib/use-media";
import { cn } from "@/lib/utils";
import { useEffect, useEffectEvent, useId, useState } from "react";

type HousingFormProps = {
  // Resolves to what went wrong, if anything.
  onSubmit: (address: string, listing: Listing | null) => Promise<string | null>;
  // Opens the housing that was already added from this link, if any.
  onKnown: (link: string) => boolean;
  // All there is on the page, with some help. Otherwise it is above a list.
  isPage: boolean;
};

// Why the address is asked for as well.
function reasonFor({ url, town, price, surface, place }: Listing): string {
  if (place) return `L'annonce donne ce lieu${place.meters ? ` à ${place.meters} m près` : ""}.`;
  if (!isReadable(url)) {
    return `Les annonces de ${new URL(url).hostname} ne se lisent pas d'ici. Donnez l'adresse, le lien sera gardé.`;
  }
  if (!town && price === null && surface === null) {
    return "L'annonce n'a pas pu être lue. Donnez l'adresse, le lien sera gardé.";
  }
  return `L'annonce ne dit pas où${town ? `, à part ${town}` : ""}. Donnez l'adresse, ou une adresse proche.`;
}

function Help() {
  // Only an installed app is in the "Share" list, and only on Android.
  const isInstalled = useMedia("(display-mode: standalone)");
  const canReceive = isInstalled && /android/i.test(navigator.userAgent);
  return (
    <>
      <section className="mt-3 rounded-xl bg-muted p-4">
        <h3 className="font-heading text-lg font-bold">Depuis Bien&apos;ici</h3>
        <ol className="mt-2 flex list-decimal flex-col gap-1.5 pl-5 text-[15px]">
          <li>Ouvrez l&apos;annonce et touchez Partager.</li>
          <li>{canReceive ? "Choisissez The Good Spot." : "Copiez le lien."}</li>
          <li>
            {canReceive ? "Le" : "Collez-le ici : le"} prix, la surface et le lieu se remplissent.
          </li>
        </ol>
      </section>
      <p className="text-sm text-muted-foreground">
        Pour les autres sites, donnez l&apos;adresse, puis le prix et la surface.
      </p>
    </>
  );
}

// Tests a housing from the link of its listing, or from its address.
export function HousingForm({ onSubmit, onKnown, isPage }: HousingFormProps) {
  const id = useId();
  const [text, setText] = useState("");
  // Once it is known that a link is not enough.
  const [listing, setListing] = useState<Listing | null>(null);
  const [address, setAddress] = useState("");
  const [wasChanged, setWasChanged] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isTesting, setIsTesting] = useState(false);
  const textRef = useFocus<HTMLInputElement>(!listing && (isPage || wasChanged));
  const addressRef = useFocus<HTMLInputElement>(listing !== null);

  function clear() {
    setText("");
    setListing(null);
    setAddress("");
    setError(null);
  }

  // Resolves to what went wrong, if anything. What was typed is kept, to be corrected.
  async function testLink(link: string): Promise<string | null> {
    if (onKnown(link)) return null;
    const read = isReadable(link)
      ? await readListing(link).catch(() => unreadListing(link))
      : unreadListing(link);
    const problem = read.place && (await onSubmit(read.place.address, read));
    if (read.place && !problem) return null;
    setListing(read);
    setAddress(read.place?.address ?? "");
    // Empty when the address is only still to be given.
    return problem ?? "";
  }

  async function test(pasted: string) {
    setError(null);
    setIsTesting(true);
    const link = listing ? null : findLink(pasted);
    const problem = await (link
      ? testLink(link)
      : onSubmit(listing ? address : pasted.trim(), listing));
    setIsTesting(false);
    if (problem === null) clear();
    else setError(problem || null);
  }

  const testShared = useEffectEvent(() => {
    const shared = takeShared();
    if (!shared) return;
    setText(shared);
    test(shared);
  });
  // It can only be read once, and leads to the same changes as typing it.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => testShared(), []);

  const known = listing && { ...NO_DETAILS, price: listing.price, surface: listing.surface };
  const facts = known && [priceText(known), homeSummary(known, listing.isNew)].filter(Boolean).join(" · ");
  const button = (
    <Button type="submit" disabled={isTesting} className={cn(isPage && "h-12")}>
      {isTesting ? "Test…" : "Tester"}
    </Button>
  );

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        test(text);
      }}
      className="flex flex-col gap-2"
    >
      {listing && (
        <div id={`${id}-reason`} className="pb-1 text-[15px]">
          {facts && <p className="font-bold">{facts}</p>}
          <p className="text-muted-foreground">{reasonFor(listing)}</p>
        </div>
      )}
      <Label htmlFor={id} className="font-semibold">
        {listing ? "Adresse du logement" : "Lien ou adresse de l'annonce"}
      </Label>
      <div className={cn("flex gap-2", isPage && "flex-col gap-3")}>
        {listing ? (
          <Input
            key="address"
            ref={addressRef}
            id={id}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Numéro, rue et ville"
            autoComplete="off"
            aria-describedby={`${id}-reason`}
            required
            className={cn(isPage && "h-12")}
          />
        ) : (
          <Input
            key="text"
            ref={textRef}
            id={id}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Collez le lien ou l'adresse"
            autoComplete="off"
            required
            className={cn(isPage && "h-12")}
          />
        )}
        {button}
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {listing && (
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            clear();
            setWasChanged(true);
          }}
          className="-ml-4 self-start"
        >
          Changer d&apos;annonce
        </Button>
      )}
      {isPage && !listing && <Help />}
    </form>
  );
}
