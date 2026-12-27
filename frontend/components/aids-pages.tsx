"use client";

import { BuyerAnswersList } from "@/components/buyer-answers";
import { BuyerQuestions, type AidsView, type Buyer } from "@/components/buyer-questions";
import { SubPage } from "@/components/sub-page";
import type { BuyerAnswers, SavedAnswers } from "@/lib/buyer";
import { parentOf, type AidsStep } from "@/lib/view";
import type { ReactNode } from "react";

const TITLE = "Nos aides à l'achat";

const isQuestion = (step?: AidsStep) => step !== undefined && step !== "reponses";

// On a phone, a question has the whole screen.
export const isAsking = (answers: SavedAnswers, step?: AidsStep) =>
  answers !== "error" && (answers === "none" || isQuestion(step));

type AidsPagesProps = {
  base: AidsView;
  step?: AidsStep;
  parentLabel: string;
  lastLabel: string;
  buyer: Buyer;
  // What the answers give. Without it, they are what there is to see.
  children?: (answers: BuyerAnswers) => ReactNode;
};

// The questions until they are answered, then what that gives.
export function AidsPages({ base, step, parentLabel, lastLabel, buyer, children }: AidsPagesProps) {
  const { answers, onSave } = buyer;
  const top = { parent: parentOf(base)!, parentLabel, title: TITLE };
  if (answers === "error") {
    return (
      <SubPage {...top}>
        <p role="alert" className="pt-3 text-sm">
          Vos réponses n&apos;ont pas pu être chargées. Rechargez la page.
        </p>
      </SubPage>
    );
  }
  if (answers === "none" || isQuestion(step)) {
    return (
      <BuyerQuestions
        base={base}
        step={step}
        answersView={children ? { ...base, step: "reponses" } : base}
        answersLabel={children ? "Nos réponses" : TITLE}
        lastLabel={lastLabel}
        buyer={buyer}
      />
    );
  }
  if (children && !step) return <SubPage {...top}>{children(answers)}</SubPage>;
  return (
    <SubPage {...(children ? { parent: base, parentLabel: TITLE, title: "Nos réponses" } : top)}>
      <p className="pt-1 text-sm text-muted-foreground">
        {children
          ? "Les mêmes pour tous vos logements."
          : "Les montants dépendent du logement : ils sont sur la fiche de chacun."}
      </p>
      <BuyerAnswersList base={base} answers={answers} onSave={onSave} />
    </SubPage>
  );
}
