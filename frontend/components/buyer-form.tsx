"use client";

import { Choice } from "@/components/choice";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  answersToForm,
  incomeYears,
  isRecentOwner,
  NO_ANSWERS,
  parseBuyerForm,
  type BuyerAnswers,
  type BuyerForm as Form,
  type LastOwned,
} from "@/lib/buyer";
import { useId, useState } from "react";

const PEOPLE = Array.from({ length: 8 }, (_, i) => ({
  value: String(i + 1),
  label: i === 7 ? "8 ou +" : String(i + 1),
}));
const LAST_OWNED: { value: LastOwned; label: string }[] = [
  { value: "still", label: "Nous le sommes encore" },
  { value: "recently", label: "Depuis moins de 2 ans" },
  { value: "over_2_years", label: "Depuis 2 à 10 ans" },
  { value: "over_10_years", label: "Depuis plus de 10 ans, ou jamais propriétaires" },
];
const YES_NO = [
  { value: "yes", label: "Oui" },
  { value: "no", label: "Non" },
];

type BuyerFormProps = {
  // Null when they were never given.
  answers: BuyerAnswers | null;
  // Resolves to false when they are not in the database. Null erases them.
  onSave: (answers: BuyerAnswers | null) => Promise<boolean>;
  onCancel: () => void;
};

// What decides which aids they can have, asked once for all the housings.
export function BuyerForm({ answers, onSave, onCancel }: BuyerFormProps) {
  const id = useId();
  const [form, setForm] = useState<Form>(answers ? answersToForm(answers) : NO_ANSWERS);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const years = incomeYears();

  const field = (name: keyof Form) => ({
    value: form[name],
    onChange: (value: string) => setForm({ ...form, [name]: value }),
  });

  async function save(values: BuyerAnswers | null) {
    setError(null);
    setIsSaving(true);
    // Once saved, this form is replaced.
    if (await onSave(values)) return;
    setIsSaving(false);
    setError("Vos réponses n'ont pas pu être enregistrées. Réessayez.");
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = parseBuyerForm(form);
    if ("error" in parsed) setError(parsed.error);
    else save(parsed.answers);
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-5 pt-3">
      <Choice
        title="Combien serez-vous dans le logement ?"
        options={PEOPLE}
        columns={4}
        {...field("people")}
      />
      <Choice
        title="Depuis quand n'êtes-vous plus propriétaires de votre résidence principale ?"
        help="Comptez depuis que vous l'avez vendue ou quittée : pas l'année de l'achat. Un logement que vous louez à d'autres ne compte pas. Répondez pour ceux qui emprunteront : si vos réponses diffèrent, choisissez la plus récente."
        isHelpFirst
        options={LAST_OWNED}
        columns={1}
        {...field("lastOwned")}
      />
      {isRecentOwner(form.lastOwned) && (
        <Choice
          title="Êtes-vous dans l'un de ces cas ?"
          help="Vous n'avez que l'usufruit ou la nue-propriété de votre résidence principale ; un futur occupant a une carte mobilité avec la mention invalidité, une invalidité de 2e ou 3e catégorie, l'AAH ou l'AEEH ; une catastrophe l'a rendue inhabitable depuis moins de 2 ans."
          isHelpFirst
          options={YES_NO}
          {...field("isExempt")}
        />
      )}
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-income`} className="leading-normal font-semibold">
          Vos revenus fiscaux de référence, additionnés (€)
        </Label>
        <Input
          id={`${id}-income`}
          value={form.income}
          onChange={(e) => setForm({ ...form, income: e.target.value })}
          inputMode="numeric"
          autoComplete="off"
          aria-describedby={`${id}-income-help`}
        />
        <p id={`${id}-income-help`} className="text-xs text-muted-foreground">
          De tous les futurs occupants, sur les avis d&apos;impôt {years.notice} (revenus{" "}
          {years.income}), pour un prêt demandé en {years.loan}.
        </p>
      </div>
      <Choice
        title="L'un de vous travaille-t-il dans une entreprise privée d'au moins 10 salariés ?"
        help="Hors secteur agricole."
        options={YES_NO}
        {...field("isPrivateEmployee")}
      />
      <Choice title="Louez-vous un logement social ?" options={YES_NO} {...field("isSocialTenant")} />
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="button" variant="ghost" onClick={onCancel} className="text-muted-foreground">
          Annuler
        </Button>
        <Button type="submit" className="flex-1" disabled={isSaving}>
          {isSaving ? "Enregistrement…" : "Voir nos aides"}
        </Button>
      </div>
      <p className="text-center text-xs text-muted-foreground">
        Vos réponses sont enregistrées dans votre compte et ne servent qu&apos;à ce calcul.
      </p>
      {answers && (
        <Button
          type="button"
          variant="ghost"
          onClick={() => save(null)}
          disabled={isSaving}
          className="text-destructive hover:text-destructive"
        >
          Effacer nos réponses
        </Button>
      )}
    </form>
  );
}
