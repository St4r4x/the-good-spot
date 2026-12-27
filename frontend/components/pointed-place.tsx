"use client";

import { FieldError } from "@/components/field-error";
import { Button } from "@/components/ui/button";
import { splitHome, type Home } from "@/lib/housing";
import { nearestAddress, type NearestAddress } from "@/lib/nearest-address";
import type { Person } from "@/lib/people";
import { pointVerdict } from "@/lib/trip";
import { useAnswer } from "@/lib/use-answer";
import { useCloseWatcher } from "@/lib/use-close-watcher";
import { useFocus } from "@/lib/use-focus";
import { cn } from "@/lib/utils";
import { useId, useState } from "react";

export type Point = { lat: number; lon: number };

// Further, it says nothing of what was pointed at.
const MAX_METERS = 150;

async function addressNear({ lat, lon }: Home): Promise<NearestAddress | null> {
  const found = await nearestAddress(lat, lon);
  return found && found.distance <= MAX_METERS ? found : null;
}

type PointedPlaceProps = {
  point: Point;
  // Whether it is in the zone of each person.
  isInside: [boolean, boolean];
  people: [Person, Person];
  // Resolves to what went wrong, if anything.
  onTest: (address: string) => Promise<string | null>;
  onClose: () => void;
  className?: string;
};

// What was pressed on the map for a while: its address, who it is near enough for, and a way to
// test it.
export function PointedPlace({ point, isInside, people, onTest, onClose, className }: PointedPlaceProps) {
  const id = useId();
  const found = useAnswer(addressNear, { ...point, resolvedAddress: "" });
  const titleRef = useFocus<HTMLHeadingElement>(true);
  const [isTesting, setIsTesting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useCloseWatcher(onClose);

  const place = found !== null && typeof found === "object" ? found : null;
  const { street, town } = place
    ? splitHome({ resolvedAddress: place.address, locationMeters: 0 })
    : { street: null, town: null };
  const isBoth = isInside.every(Boolean);

  async function handleTest(address: string) {
    setError(null);
    setIsTesting(true);
    setError(await onTest(address));
    setIsTesting(false);
  }

  return (
    <section aria-labelledby={id} className={className}>
      <div>
        <h2 id={id} ref={titleRef} tabIndex={-1} className="font-bold outline-none">
          {street ??
            (found === "loading"
              ? "Recherche de l'adresse…"
              : found === "error"
                ? "L'adresse n'a pas pu être cherchée"
                : "Pas d'adresse ici")}
        </h2>
        <p className="text-sm text-muted-foreground">
          {town ?? (found === null ? "Appuyez plus près d'une rue." : found === "error" && "Réessayez.")}
        </p>
        <p className={cn("pt-1 text-sm font-semibold", isBoth ? "text-primary" : "text-destructive")}>
          {pointVerdict(isInside, people)}
        </p>
      </div>
      <FieldError>{error}</FieldError>
      <div className="grid auto-cols-fr grid-flow-col gap-3">
        <Button type="button" variant="outline" onClick={onClose}>
          Fermer
        </Button>
        {(place || found === "loading") && (
          <Button type="button" disabled={!place || isTesting} onClick={() => handleTest(place!.address)}>
            {isTesting ? "Test…" : "Tester ici"}
          </Button>
        )}
      </div>
    </section>
  );
}
