"use client";

import { Button } from "@/components/ui/button";
import { EMPTY_WORKPLACES, PeopleFields, TravelFields } from "@/components/workplace-fields";
import { profileToUpsert } from "@/lib/profile";
import { supabase } from "@/lib/supabase/client";
import { isMissingMode, savedToWorkplacesUpsert } from "@/lib/sync";
import { useRouter } from "next/navigation";
import { useState } from "react";

export function OnboardingWizard({ userId }: { userId: string }) {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2>(1);
  const [value, setValue] = useState(EMPTY_WORKPLACES);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const firstName = value.name1?.trim() ?? "";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!firstName) return;
    if (step === 1) {
      setStep(2);
      return;
    }
    setError(null);
    setIsSaving(true);
    // One after the other: an account counts as complete once both exist.
    const saves = [
      () => supabase!.from("profiles").upsert(profileToUpsert({ firstName }, userId)),
      () => supabase!.from("workplaces").upsert(savedToWorkplacesUpsert(value, userId)),
    ];
    for (const save of saves) {
      const { error } = await save();
      if (error) {
        setIsSaving(false);
        setError("Votre recherche n'a pas pu être enregistrée. Réessayez.");
        return;
      }
    }
    router.push("/app");
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <div>
        <p className="text-sm font-semibold text-muted-foreground">Étape {step} sur 2</p>
        <h1 className="mt-1 font-heading text-3xl leading-tight font-bold text-balance">
          {step === 1 ? "Où travaillez-vous, tous les deux ?" : "Combien de temps, et comment ?"}
        </h1>
      </div>
      {step === 1 ? (
        <PeopleFields value={value} onChange={setValue} isFirstNameRequired />
      ) : (
        <TravelFields value={value} onChange={setValue} />
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        {step === 2 && (
          <Button type="button" variant="outline" onClick={() => setStep(1)}>
            Retour
          </Button>
        )}
        <Button
          type="submit"
          className="flex-1"
          disabled={isSaving || (step === 2 && isMissingMode(value))}
        >
          {step === 1 ? "Continuer" : isSaving ? "Un instant…" : "Voir notre zone"}
        </Button>
      </div>
      {step === 1 && (
        <p className="text-sm text-muted-foreground">Ensuite : vos transports et votre durée max.</p>
      )}
    </form>
  );
}
