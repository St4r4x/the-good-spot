"use client";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { EMPTY_WORKPLACES, PeopleFields, TravelFields } from "@/components/workplace-fields";
import { isMissingMode, type SavedWorkplaces } from "@/lib/sync";
import { useState } from "react";

type WorkplaceFormProps = {
  // Resolves to what went wrong, if anything.
  onSubmit: (workplaces: SavedWorkplaces) => Promise<string | null>;
  onCancel: () => void;
  // While another zone is being computed.
  isBusy: boolean;
  resolved: [string | null, string | null];
  initialWorkplaces?: SavedWorkplaces;
};

// The form is taller than the screen on mobile. Defined once, so that it only runs when the
// message appears.
function scrollIntoView(element: HTMLElement | null) {
  element?.scrollIntoView?.({ block: "nearest" });
}

export function WorkplaceForm({
  onSubmit,
  onCancel,
  isBusy,
  resolved,
  initialWorkplaces = EMPTY_WORKPLACES,
}: WorkplaceFormProps) {
  const [value, setValue] = useState(initialWorkplaces);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isMissingMode(value)) return;
    setError(null);
    setError(await onSubmit(value));
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4 pt-4">
      <PeopleFields value={value} onChange={setValue} resolved={resolved} />
      <TravelFields value={value} onChange={setValue} />
      {error && (
        <p ref={scrollIntoView} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="button" variant="outline" onClick={onCancel}>
          Annuler
        </Button>
        <Button type="submit" className="flex-1" disabled={isBusy || isMissingMode(value)}>
          {isBusy && <Spinner />}
          {isBusy ? "Calcul…" : "Calculer la zone"}
        </Button>
      </div>
    </form>
  );
}
