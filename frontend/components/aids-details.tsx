"use client";

import { BuyerAids } from "@/components/buyer-aids";
import { BuyerForm } from "@/components/buyer-form";
import { LINK_CLASS } from "@/components/view-link";
import type { BuyerAnswers, SavedAnswers } from "@/lib/buyer";
import { peopleLabel } from "@/lib/buyer";
import type { HousingMarker } from "@/lib/housing";
import { useAids } from "@/lib/use-home";
import { goUp } from "@/lib/view";
import { useState } from "react";

export type Buyer = {
  answers: SavedAnswers;
  // Resolves to false when they are not in the database. Null erases them.
  onSave: (answers: BuyerAnswers | null) => Promise<boolean>;
};

export const ASKED_ONCE = "Quelques questions, une seule fois pour tous vos logements.";

function describe({ isNew, details: { price } }: HousingMarker, answers: BuyerAnswers): string {
  const flat = `Appartement ${isNew ? "neuf" : "ancien"}`;
  const cost = price === null ? "" : ` à ${price.toLocaleString("fr-FR")}\u00a0€`;
  return `${flat}${cost}, ${peopleLabel(answers)}`;
}

// Which aids they can have to buy this housing, from a few questions asked once.
export function AidsDetails({ housing, buyer: { answers, onSave } }: { housing: HousingMarker; buyer: Buyer }) {
  const given = typeof answers === "object" ? answers : null;
  const aids = useAids(housing, given);
  const [isChanging, setIsChanging] = useState(false);

  if (answers === "error") {
    return <p role="alert" className="pt-3 text-sm">Vos réponses n&apos;ont pas pu être chargées. Rechargez la page.</p>;
  }
  if (!given || isChanging) {
    return (
      <>
        <p className="pt-1 text-sm text-muted-foreground">{ASKED_ONCE}</p>
        <BuyerForm
          answers={given}
          onSave={async (values) => {
            const isSaved = await onSave(values);
            if (isSaved) setIsChanging(false);
            if (isSaved && !values) goUp();
            return isSaved;
          }}
          onCancel={() => (given ? setIsChanging(false) : goUp())}
        />
      </>
    );
  }
  return (
    <div className="flex flex-col pt-3 text-sm">
      <div className="flex items-center justify-between gap-3 rounded-lg bg-muted pl-3.5">
        <p>{describe(housing, given)}</p>
        <button
          type="button"
          onClick={() => setIsChanging(true)}
          aria-label="Modifier nos réponses"
          className={`${LINK_CLASS} shrink-0 cursor-pointer px-3`}
        >
          Modifier
        </button>
      </div>
      {aids === "loading" && <p role="status" className="pt-4">Calcul de vos aides…</p>}
      {aids === "error" && <p role="alert" className="pt-4">Les aides n&apos;ont pas pu être chargées.</p>}
      {aids === null && (
        <p className="pt-4">Ces aides sont pour l&apos;achat d&apos;un logement en Île-de-France.</p>
      )}
      {aids && typeof aids === "object" && <BuyerAids aids={aids} />}
    </div>
  );
}
