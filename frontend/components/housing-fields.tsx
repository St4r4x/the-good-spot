"use client";

import { Choice } from "@/components/choice";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Goal } from "@/lib/goal";
import type { HousingMarker } from "@/lib/housing";
import {
  detailsToForm,
  MAX_NOTES_LENGTH,
  parseDetailsForm,
  type HousingDetails,
  type HousingDetailsForm,
} from "@/lib/housing-details";
import { useId, useState } from "react";

type FieldName = keyof HousingDetailsForm;

// What was typed about a housing since the last save.
export type Draft = Partial<HousingDetailsForm>;

export type EditableHousing = {
  housing: HousingMarker;
  goal: Goal | null;
  draft: Draft;
  onDraft: (update: (draft: Draft) => Draft) => void;
  // They resolve to false when it is not in the database.
  onSaveDetails: (changes: Partial<HousingDetails>) => Promise<boolean>;
  onSaveIsNew: (isNew: boolean) => Promise<boolean>;
};

const PRICE_FIELDS: FieldName[] = ["price", "surface"];
const LISTING_FIELDS: FieldName[] = ["listingUrl", "notes"];

const hasDraft = (fields: FieldName[], draft: Draft) => fields.some((name) => name in draft);
export const hasPriceDraft = (draft: Draft) => hasDraft(PRICE_FIELDS, draft);
export const hasListingDraft = (draft: Draft) => hasDraft(LISTING_FIELDS, draft);

// What a form shows and does for some of the fields.
function useFields(
  names: FieldName[],
  { housing, draft, onDraft, onSaveDetails }: EditableHousing,
  onSaved?: () => void
) {
  const id = useId();
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<"idle" | "saving" | "saved">("idle");
  const form = { ...detailsToForm(housing.details), ...draft };

  const field = (name: FieldName) => ({
    id: `${id}-${name}`,
    value: form[name],
    onChange: (e: { target: { value: string } }) => {
      const { value } = e.target;
      onDraft((current) => ({ ...current, [name]: value }));
      setStatus("idle");
    },
  });

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = parseDetailsForm({
      ...detailsToForm(housing.details),
      ...Object.fromEntries(names.map((name) => [name, form[name]])),
    });
    if ("error" in parsed) {
      setError(parsed.error);
      return;
    }
    setError(null);
    setStatus("saving");
    const isSaved = await onSaveDetails(
      Object.fromEntries(names.map((name) => [name, parsed.details[name]]))
    );
    setStatus(isSaved ? "saved" : "idle");
    if (!isSaved) {
      setError("Ce n'est pas enregistré. Réessayez.");
      return;
    }
    // Unless something was typed while saving.
    onDraft((current) =>
      Object.fromEntries(
        Object.entries(current).filter(
          ([name, value]) => !names.includes(name as FieldName) || value !== form[name as FieldName]
        )
      )
    );
    onSaved?.();
  }

  const outcome = (
    <>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {status === "saved" && (
        <p role="status" className="text-sm text-primary">
          C&apos;est enregistré.
        </p>
      )}
    </>
  );
  return { field, handleSubmit, isSaving: status === "saving", isChanged: hasDraft(names, draft), outcome };
}

const MARKET_OPTIONS = [
  { value: "old", label: "Ancien" },
  { value: "new", label: "Neuf" },
];

// Saved as soon as it is chosen.
function OldOrNew({ housing, onSaveIsNew }: EditableHousing) {
  const [isUnsaved, setIsUnsaved] = useState(false);
  return (
    <div>
      <Choice
        title="Ancien ou neuf"
        options={MARKET_OPTIONS}
        value={housing.isNew ? "new" : "old"}
        onChange={async (value) => setIsUnsaved(!(await onSaveIsNew(value === "new")))}
      />
      {isUnsaved && (
        <p role="alert" className="pt-1 text-sm text-destructive">
          Ce choix n&apos;a pas pu être enregistré. Réessayez.
        </p>
      )}
    </div>
  );
}

const priceName = (goal: Goal | null) => {
  if (goal === null) return "Prix ou loyer (€)";
  return goal === "rent" ? "Loyer par mois (€)" : "Prix (€)";
};

type PriceFormProps = EditableHousing & {
  // Always offers to save, even before anything is typed.
  isAsking?: boolean;
  onSaved?: () => void;
};

export function PriceForm({ isAsking, onSaved, ...editable }: PriceFormProps) {
  const { field, handleSubmit, isSaving, isChanged, outcome } = useFields(
    PRICE_FIELDS,
    editable,
    onSaved
  );
  const [price, surface] = [field("price"), field("surface")];
  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={price.id}>{priceName(editable.goal)}</Label>
          <Input {...price} inputMode="numeric" autoComplete="off" />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={surface.id}>Surface (m²)</Label>
          <Input {...surface} inputMode="decimal" autoComplete="off" />
        </div>
      </div>
      {editable.goal !== "rent" && <OldOrNew {...editable} />}
      {(isAsking || isChanged) && (
        <Button type="submit" disabled={isSaving}>
          {isSaving ? "Enregistrement…" : "Enregistrer"}
        </Button>
      )}
      {outcome}
    </form>
  );
}

type ListingFormProps = EditableHousing & {
  // Resolves to false when it is still in the database.
  onRemove: () => Promise<boolean>;
};

export function ListingForm({ onRemove, ...editable }: ListingFormProps) {
  const { field, handleSubmit, isSaving, outcome } = useFields(LISTING_FIELDS, editable);
  const [isKept, setIsKept] = useState(false);
  const [listingUrl, notes] = [field("listingUrl"), field("notes")];
  return (
    <>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4 pt-5">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={listingUrl.id}>Lien de l&apos;annonce</Label>
          <Input
            {...listingUrl}
            inputMode="url"
            autoComplete="off"
            autoCapitalize="none"
            placeholder="https://"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={notes.id}>Notes</Label>
          <textarea
            {...notes}
            rows={6}
            maxLength={MAX_NOTES_LENGTH}
            className="w-full min-w-0 rounded-lg border border-input bg-card px-3 py-2 text-base outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm"
          />
        </div>
        <Button type="submit" disabled={isSaving}>
          {isSaving ? "Enregistrement…" : "Enregistrer"}
        </Button>
        {outcome}
      </form>
      <div className="mt-8 border-t border-border pt-3">
        <Button
          type="button"
          variant="ghost"
          onClick={async () => setIsKept(!(await onRemove()))}
          className="-ml-4 text-destructive hover:text-destructive"
        >
          Supprimer ce logement
        </Button>
        {isKept && (
          <p role="alert" className="text-sm text-destructive">
            Ce logement n&apos;a pas pu être supprimé. Réessayez.
          </p>
        )}
      </div>
    </>
  );
}
