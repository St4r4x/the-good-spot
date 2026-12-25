"use client";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { EMPTY_WORKPLACES, PeopleFields, TravelFields } from "@/components/workplace-fields";
import { isMissingMode, type SavedWorkplaces } from "@/lib/sync";
import { useState } from "react";

type WorkplaceFormProps = {
  onSubmit: (workplaces: SavedWorkplaces) => void;
  // Absent when there is no zone to go back to.
  onCancel?: () => void;
  isLoading: boolean;
  resolved: [string | null, string | null];
  error: string | null;
  initialWorkplaces?: SavedWorkplaces;
};

// The form is taller than the sheet it sits in on mobile. Defined once, so that
// it only runs when the message appears.
function scrollIntoView(element: HTMLElement | null) {
  element?.scrollIntoView?.({ block: "nearest" });
}

export function WorkplaceForm({
  onSubmit,
  onCancel,
  isLoading,
  resolved,
  error,
  initialWorkplaces = EMPTY_WORKPLACES,
}: WorkplaceFormProps) {
  const [value, setValue] = useState(initialWorkplaces);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!isMissingMode(value)) onSubmit(value);
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4 p-4">
      <h2 className="font-heading text-lg font-bold">Votre recherche</h2>
      <PeopleFields value={value} onChange={setValue} resolved={resolved} />
      <TravelFields value={value} onChange={setValue} />
      {error && (
        <p ref={scrollIntoView} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel}>
            Annuler
          </Button>
        )}
        <Button type="submit" className="flex-1" disabled={isLoading || isMissingMode(value)}>
          {isLoading && <Spinner />}
          {isLoading ? "Calcul…" : "Calculer la zone"}
        </Button>
      </div>
    </form>
  );
}
