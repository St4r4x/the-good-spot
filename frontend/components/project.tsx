import { Choice } from "@/components/choice";
import { MY_PLACES_HINT } from "@/components/my-places";
import { PageTitle } from "@/components/sub-page";
import { SearchSummary } from "@/components/search-summary";
import { LINK_CLASS, ViewLink } from "@/components/view-link";
import type { PoiGroup } from "@/lib/api";
import { answersLabel, type SavedAnswers } from "@/lib/buyer";
import { goalOf, type Goal } from "@/lib/goal";
import type { Person } from "@/lib/people";
import { POI_GROUP_ICONS, POI_GROUP_LABELS } from "@/lib/pois";
import type { TravelSettings } from "@/lib/sync";
import type { ProjectPage } from "@/lib/view";
import { LogOut } from "lucide-react";
import { useState, type ReactNode } from "react";

type SectionProps = {
  title: string;
  // Where it is changed, and what to call that.
  page?: ProjectPage;
  action?: string;
  children: ReactNode;
};

function Section({ title, page, action = "Modifier", children }: SectionProps) {
  return (
    <section className="border-t border-border px-5 pt-2 pb-4 ">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <h3 className="font-bold">{title}</h3>
        {page && (
          <ViewLink to={{ space: "project", page }} className={LINK_CLASS}>
            {action}
            {action === "Modifier" && <span className="sr-only"> : {title}</span>}
          </ViewLink>
        )}
      </div>
      {children}
    </section>
  );
}

const GOALS = [
  { value: "buy", label: "Acheter" },
  { value: "rent", label: "Louer" },
  { value: "both", label: "Les deux" },
];

type GoalChoiceProps = {
  goal: Goal | null;
  // Resolves to false when it is not in the database.
  onSaveGoal: (goal: Goal | null) => Promise<boolean>;
};

// What only the others need is not shown.
function GoalChoice({ goal, onSaveGoal }: GoalChoiceProps) {
  const [isUnsaved, setIsUnsaved] = useState(false);
  return (
    <div className="px-5 pt-1 pb-4 md:pt-4">
      <Choice
        title="Ce que nous cherchons"
        options={GOALS}
        value={goal ?? "both"}
        onChange={async (value) => setIsUnsaved(!(await onSaveGoal(goalOf(value))))}
      />
      {isUnsaved && (
        <p role="alert" className="pt-1 text-sm text-destructive">
          Ce choix n&apos;a pas pu être enregistré. Réessayez.
        </p>
      )}
    </div>
  );
}

type ProjectProps = GoalChoiceProps & {
  email: string;
  people: [Person, Person];
  addresses: [string, string];
  settings: [TravelSettings, TravelSettings];
  answers: SavedAnswers;
  poiGroups: PoiGroup[];
  myPlaces: ReactNode;
  onSignOut: () => void;
};

// What is the same for all the housings.
export function Project({
  goal,
  onSaveGoal,
  email,
  people,
  addresses,
  settings,
  answers,
  poiGroups,
  myPlaces,
  onSignOut,
}: ProjectProps) {
  return (
    <>
      <PageTitle className="px-5 pt-5 pb-3 md:sr-only">Notre projet</PageTitle>
      <GoalChoice goal={goal} onSaveGoal={onSaveGoal} />
      <Section title="Nos trajets" page="trajets">
        <SearchSummary people={people} addresses={addresses} settings={settings} />
      </Section>
      {goal === "rent" ? null : answers === "error" ? (
        <Section title="Nos aides à l'achat">
          <p role="alert" className="text-sm text-destructive">
            Vos réponses n&apos;ont pas pu être chargées. Rechargez la page.
          </p>
        </Section>
      ) : (
        <Section
          title="Nos aides à l'achat"
          page="aides"
          action={answers === "none" ? "Trouver nos aides" : undefined}
        >
          <p className="text-sm text-muted-foreground">
            {answers === "none"
              ? "Prêt à taux zéro, prêt Action Logement… Quelques questions suffisent."
              : `${answersLabel(answers)}. Les montants sont sur la fiche de chaque logement.`}
          </p>
        </Section>
      )}
      <Section title="Nos lieux">
        <p className="pb-3 text-sm text-muted-foreground">{MY_PLACES_HINT}</p>
        {myPlaces}
      </Section>
      <Section title="Ce qui compte autour" page="autour">
        {poiGroups.length ? (
          <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-sm">
            {poiGroups.map((group) => {
              const Icon = POI_GROUP_ICONS[group];
              return (
                <li key={group} className="flex items-center gap-1.5">
                  <Icon aria-hidden className="size-4 text-muted-foreground" />
                  {POI_GROUP_LABELS[group]}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">
            Écoles, parcs, marchés… Choisissez ce qui s&apos;affiche sur la carte et autour de chaque
            logement.
          </p>
        )}
      </Section>
      <div className="border-y border-border md:border-b-0">
        <button
          type="button"
          onClick={onSignOut}
          className="flex min-h-13 w-full cursor-pointer items-center gap-3 px-5 py-2 text-left text-sm outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
        >
          <LogOut aria-hidden className="size-5 shrink-0 text-muted-foreground" />
          <span className="min-w-0">
            <span className="block font-semibold">Se déconnecter</span>
            <span className="block truncate text-muted-foreground">{email}</span>
          </span>
        </button>
      </div>
    </>
  );
}
