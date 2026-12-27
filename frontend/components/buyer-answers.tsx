"use client";

import type { AidsView, Buyer } from "@/components/buyer-questions";
import { LineLink } from "@/components/line-link";
import { Button } from "@/components/ui/button";
import {
  LAST_OWNED_LABELS,
  peopleLabel,
  questionsFor,
  type BuyerAnswers,
  type Question,
} from "@/lib/buyer";
import { goBackTo, parentOf } from "@/lib/view";
import { useState } from "react";

const yesOrNo = (value: boolean) => (value ? "Oui" : "Non");

const LINES: Record<Question, { title: string; value: (answers: BuyerAnswers) => string }> = {
  personnes: { title: "Dans le logement", value: peopleLabel },
  proprietaires: {
    title: "Propriétaires de votre résidence principale",
    value: ({ lastOwned }) => LAST_OWNED_LABELS[lastOwned],
  },
  exceptions: {
    title: "Usufruit, invalidité ou catastrophe",
    value: ({ isExempt }) => yesOrNo(isExempt),
  },
  revenus: {
    title: "Revenus fiscaux de référence",
    value: ({ income }) => `${income.toLocaleString("fr-FR")}\u00a0€ par an`,
  },
  entreprise: {
    title: "Salarié d'une entreprise privée de 10 personnes ou plus",
    value: ({ isPrivateEmployee }) => yesOrNo(isPrivateEmployee),
  },
  "logement-social": {
    title: "Locataires d'un logement social",
    value: ({ isSocialTenant }) => yesOrNo(isSocialTenant),
  },
};

type BuyerAnswersListProps = { base: AidsView; answers: BuyerAnswers; onSave: Buyer["onSave"] };

// The answers, to change one by one.
export function BuyerAnswersList({ base, answers, onSave }: BuyerAnswersListProps) {
  const [isErasing, setIsErasing] = useState(false);
  const [isKept, setIsKept] = useState(false);

  async function handleErase() {
    setIsErasing(true);
    setIsKept(false);
    // Without answers, there is nothing left to show here.
    if (await onSave(null)) goBackTo(parentOf(base)!);
    else {
      setIsErasing(false);
      setIsKept(true);
    }
  }

  return (
    <>
      <ul className="-mx-5 mt-4 border-b border-border">
        {questionsFor(answers).map((question) => (
          <LineLink
            key={question}
            to={{ ...base, step: question }}
            title={LINES[question].title}
            value={LINES[question].value(answers)}
          />
        ))}
      </ul>
      <Button
        variant="ghost"
        onClick={handleErase}
        disabled={isErasing}
        className="mt-3 -ml-4 self-start text-destructive hover:text-destructive"
      >
        Effacer nos réponses
      </Button>
      {isKept && (
        <p role="alert" className="text-sm text-destructive">
          Vos réponses n&apos;ont pas pu être effacées. Réessayez.
        </p>
      )}
    </>
  );
}
