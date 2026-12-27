"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
  // The listing does not say well enough where it is: that is asked on another screen. `problem` is
  // what went wrong with the place it gives, if it gives one.
  onPlace: (listing: Listing, problem: string | null) => void;
  // All there is on the page, with some help. Otherwise it is above a list.
  isPage: boolean;
  // They come back to give another one.
  takesFocus?: boolean;
};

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
        Pour les autres sites, collez aussi le lien : vous montrerez l&apos;endroit sur une carte.
      </p>
    </>
  );
}

// Tests a housing from the link of its listing, or from its address.
export function HousingForm({ onSubmit, onKnown, onPlace, isPage, takesFocus = isPage }: HousingFormProps) {
  const id = useId();
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isTesting, setIsTesting] = useState(false);
  const ref = useFocus<HTMLInputElement>(takesFocus);

  async function testLink(link: string): Promise<void> {
    if (onKnown(link)) return;
    const listing = isReadable(link)
      ? await readListing(link).catch(() => unreadListing(link))
      : unreadListing(link);
    const problem = listing.place && (await onSubmit(listing.place.address, listing));
    if (!listing.place || problem) onPlace(listing, problem);
  }

  async function test(pasted: string) {
    setError(null);
    setIsTesting(true);
    const link = findLink(pasted);
    // What was typed is kept, to be corrected.
    const problem = link ? await testLink(link) : await onSubmit(pasted.trim(), null);
    setIsTesting(false);
    if (problem) setError(problem);
    else setText("");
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

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        test(text);
      }}
      className="flex flex-col gap-2"
    >
      <Label htmlFor={id} className="font-semibold">
        Lien ou adresse de l&apos;annonce
      </Label>
      <div className={cn("flex gap-2", isPage && "flex-col gap-3")}>
        <Input
          ref={ref}
          id={id}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Collez le lien ou l'adresse"
          autoComplete="off"
          required
          className={cn(isPage && "h-12")}
        />
        <Button type="submit" disabled={isTesting} className={cn(isPage && "h-12")}>
          {isTesting ? "Test…" : "Tester"}
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {isPage && <Help />}
    </form>
  );
}
