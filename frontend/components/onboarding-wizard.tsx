"use client";

import { AuthLayout } from "@/components/auth-layout";
import { FieldError } from "@/components/field-error";
import { TypeChip } from "@/components/poi-types";
import {
  Options,
  QuestionActions,
  QuestionProgress,
  QuestionTitle,
  type Option,
} from "@/components/question";
import { Button } from "@/components/ui/button";
import { focusFirstError, PeopleFields, TravelFields } from "@/components/workplace-fields";
import { prepareIsochrone, type PoiGroup } from "@/lib/api";
import { goalOf } from "@/lib/goal";
import {
  FIRST_STEPS,
  keepAnswers,
  openStep,
  readAnswers,
  type FirstAnswers,
  type FirstStep,
} from "@/lib/onboarding";
import { peopleOf } from "@/lib/people";
import { profileToUpsert } from "@/lib/profile";
import { peopleErrors, travelErrors, type SearchErrors } from "@/lib/search-errors";
import { addressProblem } from "@/lib/suggestions";
import { supabase } from "@/lib/supabase/client";
import { savedToWorkplacesUpsert, travelSettings, type SavedWorkplaces } from "@/lib/sync";
import { useMedia } from "@/lib/use-media";
import { backToHash, openHash, useHash } from "@/lib/view";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";

const WorkMap = dynamic(() => import("@/components/map/work-map").then((m) => m.WorkMap), {
  ssr: false,
});

const TITLES: Record<FirstStep, { title: string; help?: string }> = {
  projet: {
    title: "Que cherchez-vous ?",
    help: "Nous ne montrons que ce qui vous sert. Vous pourrez changer d'avis dans Notre projet.",
  },
  travail: { title: "Où travaillez-vous, tous les deux ?" },
  trajets: { title: "Combien de temps, et comment ?" },
  quartier: {
    title: "Qu'est-ce qui compte autour de chez vous ?",
    help: "Pour chaque logement, vous saurez où est le plus proche.",
  },
};

const GOALS: Option[] = [
  { value: "buy", label: "Acheter", hint: "Avec les prix du quartier et les aides" },
  { value: "rent", label: "Louer", hint: "Avec le loyer, les écoles et le quartier" },
  { value: "both", label: "Nous hésitons", hint: "Tout reste affiché" },
];

// The most common ones. All of them are in Notre projet.
const TYPES: PoiGroup[] = [
  "school",
  "childcare",
  "parks",
  "market",
  "supermarket",
  "bakery",
  "padel",
  "gym",
  "pool",
  "health",
  "catering",
  "culture",
];

const hashOf = (step: FirstStep) => `#${step}`;

// The last question leaves time for it: the map then shows it at once.
function prepareZone(search: SavedWorkplaces) {
  travelSettings(search).forEach(({ minutes, modes, arriveAt }, i) => {
    const address = i === 0 ? search.address1 : search.address2;
    modes.forEach((mode) => prepareIsochrone(address, Number(minutes), mode, arriveAt));
  });
}

export function OnboardingWizard({ userId }: { userId: string }) {
  const router = useRouter();
  const id = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const hash = useHash();
  const isBesideMap = useMedia("(min-width: 1024px)");
  const [answers, setAnswers] = useState(() => readAnswers(userId));
  const step = openStep(hash, answers);
  const position = FIRST_STEPS.indexOf(step);
  // The question that could not be left: what is missing shows, until it is given.
  const [checked, setChecked] = useState<FirstStep | null>(null);
  // Addresses that could be in several towns, with what to do about them.
  const [vague, setVague] = useState<Record<string, string | null>>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const { goal, search, chosen, groups } = answers;
  const people = useMemo(() => peopleOf(search), [search]);

  const [shown, setShown] = useState(step);
  if (shown !== step) {
    setShown(step);
    setChecked(null);
  }
  useEffect(() => {
    formRef.current?.scrollIntoView?.({ block: "start" });
  }, [step]);

  function change(changes: Partial<FirstAnswers>) {
    const changed = { ...answers, ...changes };
    setAnswers(changed);
    keepAnswers(userId, changed);
  }

  const errorsOf = (vagueOnes: typeof vague): SearchErrors => {
    if (step === "trajets") return travelErrors(search);
    if (step !== "travail") return {};
    return {
      ...(vagueOnes[search.address1] && { address1: vagueOnes[search.address1]! }),
      ...(vagueOnes[search.address2] && { address2: vagueOnes[search.address2]! }),
      ...peopleErrors(search, true),
    };
  };
  const isChecked = checked === step;
  const errors = isChecked ? errorsOf(vague) : {};

  // Whether there was something to correct.
  function showErrors(found: SearchErrors): boolean {
    if (!Object.keys(found).length) return false;
    flushSync(() => setChecked(step));
    focusFirstError(formRef.current);
    return true;
  }

  async function findVague(): Promise<typeof vague> {
    const typed = [search.address1, search.address2].filter((_, i) => !chosen[i]);
    const problems = await Promise.all(typed.map(addressProblem));
    return Object.fromEntries(typed.map((address, i) => [address, problems[i]]));
  }

  async function save() {
    setProblem(null);
    setIsBusy(true);
    // One after the other: an account counts as complete once both exist.
    const saves = [
      () =>
        supabase!.from("profiles").upsert(profileToUpsert(search.name1!.trim(), userId)),
      () =>
        supabase!.from("workplaces").upsert({
          ...savedToWorkplacesUpsert(search, userId),
          goal: goalOf(goal),
          default_poi_groups: groups,
        }),
    ];
    for (const save of saves) {
      const { error } = await save();
      if (error) {
        setIsBusy(false);
        setProblem("Votre recherche n'a pas pu être enregistrée. Réessayez.");
        return;
      }
    }
    keepAnswers(userId, null);
    router.replace("/app");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isBusy) return;
    if (step === "projet" && goal === null) {
      setChecked(step);
      return;
    }
    if (showErrors(errorsOf({}))) return;
    if (step === "travail") {
      setIsBusy(true);
      const found = await findVague();
      setIsBusy(false);
      setVague(found);
      if (showErrors(errorsOf(found))) return;
    }
    if (step === "trajets") prepareZone(search);
    if (step === "quartier") await save();
    else openHash(hashOf(FIRST_STEPS[position + 1]), hashOf(step));
  }

  const { title, help } = TITLES[step];
  return (
    <AuthLayout
      isQuestion
      aside={isBesideMap && position > 0 ? <WorkMap places={chosen} people={people} /> : undefined}
    >
      <form ref={formRef} onSubmit={handleSubmit} noValidate className="flex flex-1 flex-col">
        <QuestionProgress position={position} count={FIRST_STEPS.length} />
        <div key={step} className="flex flex-col pt-7 pb-6">
          <QuestionTitle id={`${id}-title`} isMain className="md:text-[28px]">
            {title}
          </QuestionTitle>
          {help && (
            <p id={`${id}-help`} className="pt-2 text-muted-foreground">
              {help}
            </p>
          )}
          <div className="flex flex-col gap-5 pt-6">
            {step === "projet" && (
              <Options
                name="goal"
                options={GOALS}
                value={goal ?? ""}
                onChange={(value) => change({ goal: value as FirstAnswers["goal"] })}
                labelledBy={`${id}-title`}
                describedBy={`${id}-help`}
              />
            )}
            {step === "travail" && (
              <PeopleFields
                value={search}
                chosen={chosen}
                onChange={(next, addresses) => change({ search: next, chosen: addresses })}
                errors={errors}
                isFirstNameRequired
              />
            )}
            {step === "trajets" && (
              <TravelFields
                value={search}
                onChange={(next) => change({ search: next })}
                errors={errors}
              />
            )}
            {step === "quartier" && (
              <div role="group" aria-labelledby={`${id}-title`} className="flex flex-wrap gap-2.5">
                {TYPES.map((group) => (
                  <TypeChip
                    key={group}
                    group={group}
                    selected={groups}
                    onChange={(selected) => change({ groups: selected })}
                    className="min-h-12 px-3.5 text-[15px] text-foreground aria-[pressed=false]:border-input"
                  />
                ))}
              </div>
            )}
            <FieldError>
              {step === "projet" && isChecked && goal === null ? "Choisissez une réponse." : problem}
            </FieldError>
          </div>
        </div>
        <QuestionActions>
          {position > 0 && (
            <Button
              type="button"
              variant="outline"
              onClick={() => backToHash(hashOf(FIRST_STEPS[position - 1]))}
              className="h-12 px-5"
            >
              Retour
            </Button>
          )}
          <Button type="submit" className="h-12 flex-1" disabled={isBusy}>
            {isBusy ? "Un instant…" : step === "quartier" ? "Voir notre zone" : "Continuer"}
          </Button>
        </QuestionActions>
      </form>
    </AuthLayout>
  );
}
