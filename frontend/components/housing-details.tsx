"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { HousingMarker } from "@/lib/housing";
import {
  detailsSummary,
  detailsToForm,
  HOUSING_STATUS_LABELS,
  MAX_NOTES_LENGTH,
  parseDetailsForm,
  type HousingDetails as Details,
  type HousingDetailsForm,
} from "@/lib/housing-details";
import { cn } from "@/lib/utils";
import { ChevronDown, ExternalLink } from "lucide-react";
import { useId, useState } from "react";

export const FIELD_CLASS =
  "w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 text-base outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm";

type HousingDetailsProps = {
  housing: HousingMarker;
  open: boolean;
  onToggle: () => void;
  // Resolves to false when the details are not in the database.
  onSave: (details: Details) => Promise<boolean>;
};

export function HousingDetails({ housing, open, onToggle, onSave }: HousingDetailsProps) {
  const id = useId();
  // What was typed since the last save. Kept here, not in the form, so closing
  // the sheet does not lose it.
  const [draft, setDraft] = useState<HousingDetailsForm | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);

  const form = draft ?? detailsToForm(housing.details);
  const summary = detailsSummary(housing.details);

  const field = (name: keyof HousingDetailsForm) => ({
    id: `${id}-${name}`,
    value: form[name],
    onChange: (e: { target: { value: string } }) => {
      setDraft({ ...form, [name]: e.target.value });
      setJustSaved(false);
    },
  });

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = parseDetailsForm(form);
    if ("error" in parsed) {
      setError(parsed.error);
      return;
    }
    setError(null);
    setIsSaving(true);
    const saved = await onSave(parsed.details);
    setIsSaving(false);
    if (saved) {
      // Unless something was typed while saving.
      setDraft((current) => (current === draft ? null : current));
      setJustSaved(true);
    } else {
      setError("La fiche n'a pas pu être enregistrée. Réessayez.");
    }
  }

  return (
    <div className="mt-1">
      {summary && <p className="text-xs font-medium text-foreground">{summary}</p>}
      <div className="flex flex-wrap items-center gap-x-4">
        <button
          type="button"
          onClick={() => {
            setJustSaved(false);
            onToggle();
          }}
          aria-expanded={open}
          aria-label={`${open ? "Fermer" : "Ouvrir"} la fiche de ${housing.resolvedAddress}`}
          className="flex min-h-11 cursor-pointer items-center gap-1 text-xs font-medium text-primary hover:underline md:min-h-7"
        >
          <ChevronDown
            aria-hidden
            className={cn(
              "size-3.5 transition-transform duration-150 motion-reduce:transition-none",
              open && "rotate-180"
            )}
          />
          {open ? "Fermer la fiche" : "Ouvrir la fiche"}
        </button>
        {housing.details.listingUrl && (
          <a
            href={housing.details.listingUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-11 items-center gap-1 text-xs font-medium text-primary hover:underline md:min-h-7"
          >
            <ExternalLink aria-hidden className="size-3.5" />
            Voir l&apos;annonce
          </a>
        )}
        {!open && draft && (
          <span className="text-xs text-muted-foreground">Saisie non enregistrée</span>
        )}
      </div>

      {open && (
        <form
          onSubmit={handleSubmit}
          className="mt-1 flex flex-col gap-3 border-t border-border pt-3"
        >
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-status`}>Statut</Label>
            <select {...field("status")} className={cn(FIELD_CLASS, "h-8")}>
              <option value="">Aucun</option>
              {Object.entries(HOUSING_STATUS_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${id}-price`}>Loyer ou prix (€)</Label>
              <Input {...field("price")} inputMode="numeric" autoComplete="off" />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${id}-surface`}>Surface (m²)</Label>
              <Input {...field("surface")} inputMode="decimal" autoComplete="off" />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-listingUrl`}>Lien de l&apos;annonce</Label>
            <Input
              {...field("listingUrl")}
              inputMode="url"
              autoComplete="off"
              autoCapitalize="none"
              placeholder="https://"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-notes`}>Notes</Label>
            <textarea
              {...field("notes")}
              rows={3}
              maxLength={MAX_NOTES_LENGTH}
              className={cn(FIELD_CLASS, "py-1.5")}
            />
          </div>
          <Button type="submit" variant="secondary" className="w-full" disabled={isSaving}>
            {isSaving ? "Enregistrement…" : "Enregistrer"}
          </Button>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          {justSaved && (
            <p role="status" className="text-sm text-primary">
              Fiche enregistrée.
            </p>
          )}
        </form>
      )}
    </div>
  );
}
