"use client";

import { ActionLine } from "@/components/action-line";
import { AidsInvite } from "@/components/aids-invite";
import { ApproximatePlace } from "@/components/approximate-place";
import { hasListingDraft, hasPriceDraft, PriceForm, type EditableHousing } from "@/components/housing-fields";
import { LineLink } from "@/components/line-link";
import { Recompute, type OnRecompute } from "@/components/recompute";
import { RemoveHousing, type OnRemove } from "@/components/remove-housing";
import { PageTitle } from "@/components/sub-page";
import { TripSummary, Verdict } from "@/components/trip-diagram";
import { CloseLink, LINK_CLASS, UpLink, ViewLink } from "@/components/view-link";
import type { SavedAnswers } from "@/lib/buyer";
import { isInvitePutOff, putOffInvite } from "@/lib/buyer-memory";
import type { PoiGroup } from "@/lib/api";
import { isRented } from "@/lib/goal";
import {
  aidsFact,
  aroundFact,
  listingFact,
  placesFact,
  priceFact,
  rentFact,
  schoolsFact,
  tripsFact,
  WAITING,
  type Fact,
} from "@/lib/home-facts";
import { isTownOnly, splitHome } from "@/lib/housing";
import {
  homeSummary,
  HOUSING_STATUS_LABELS,
  priceText,
  type HousingStatus,
} from "@/lib/housing-details";
import type { MyPlace } from "@/lib/my-places";
import type { Person } from "@/lib/people";
import type { NearestPlace } from "@/lib/pois";
import { schoolsOf } from "@/lib/schools";
import { useAnswer, type Answer } from "@/lib/use-answer";
import { noAnswer, useAids, usePrices, useRentedEnergy } from "@/lib/use-home";
import { cn } from "@/lib/utils";
import type { Topic } from "@/lib/view";
import {
  Euro,
  ExternalLink,
  GraduationCap,
  HandCoins,
  MapPin,
  NotebookPen,
  Route,
  Share2,
  Star,
  Trees,
  type LucideIcon,
} from "lucide-react";
import { useState } from "react";

const TOPICS: { topic: Topic; Icon: LucideIcon; title: string }[] = [
  { topic: "trajets", Icon: Route, title: "Trajets" },
  { topic: "prix", Icon: Euro, title: "Prix" },
  { topic: "aides", Icon: HandCoins, title: "Aides" },
  { topic: "ecoles", Icon: GraduationCap, title: "Écoles" },
  { topic: "autour", Icon: Trees, title: "Autour" },
  { topic: "lieux", Icon: Star, title: "Nos lieux" },
  { topic: "annonce", Icon: NotebookPen, title: "Annonce et notes" },
];

function StatusSelect({ housing, onSaveDetails }: EditableHousing) {
  // Until it is saved.
  const [chosen, setChosen] = useState<HousingStatus | "" | null>(null);
  const [isUnsaved, setIsUnsaved] = useState(false);

  async function handleChange(value: HousingStatus | "") {
    setChosen(value);
    setIsUnsaved(!(await onSaveDetails({ status: value || null })));
    setChosen(null);
  }

  return (
    <>
      <select
        aria-label="Statut"
        value={chosen ?? housing.details.status ?? ""}
        onChange={(e) => handleChange(e.target.value as HousingStatus | "")}
        className="-ml-1 field-sizing-content h-11 max-w-full cursor-pointer rounded-lg bg-card text-sm font-semibold text-primary outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <option value="">Sans statut</option>
        {Object.entries(HOUSING_STATUS_LABELS).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
      {isUnsaved && (
        <p role="alert" className="w-full text-sm text-destructive">
          Ce statut n&apos;a pas pu être enregistré. Réessayez.
        </p>
      )}
    </>
  );
}

// Null when there is nothing to say there.
function factOf<T>(answer: Answer<T>, describe: (found: T) => Fact): Fact | null {
  if (answer === null) return null;
  if (answer === "loading") return { value: "Recherche…" };
  if (answer === "error") return { value: "Pas chargé : réessayez plus tard" };
  return describe(answer);
}

const ASK_FOR_AIDS: Fact = {
  value: "Trouver nos aides",
  more: "Prêt à taux zéro, prêt Action Logement…",
  isToDo: true,
};

export type HousingSheetProps = EditableHousing & {
  people: [Person, Person];
  limits: [number, number];
  hasZone: boolean;
  nearest: NearestPlace[];
  poiGroups: PoiGroup[];
  // Null when they could not be loaded.
  myPlaces: MyPlace[] | null;
  answers: SavedAnswers;
  onRecompute: OnRecompute;
  // Its price and surface were just read in its listing.
  isToCheck: boolean;
  onChecked: () => void;
};

type Props = HousingSheetProps & {
  // The one that was open until now.
  closedTopic?: Topic;
  // Or the screen that says where it is.
  wasPlacing?: boolean;
  onShare: () => void;
  onRemove: OnRemove;
};

// All that is known about a housing, on one screen. Each line opens the rest.
export function HousingSheet({ closedTopic, wasPlacing = false, onShare, onRemove, ...sheet }: Props) {
  const { housing, draft, people, limits, hasZone, nearest, poiGroups, myPlaces, goal, answers, isToCheck } =
    sheet;
  const { id, details, isNew, timesOutdated } = housing;
  const area = usePrices(housing, isNew ? "new" : "old", goal);
  const energy = useRentedEnergy(housing, goal);
  const aids = useAids(housing, typeof answers === "object" ? answers : null, goal);
  const isRough = isTownOnly(housing);
  const schools = useAnswer(isRough ? noAnswer : schoolsOf, housing);
  const [isPriceGiven, setIsPriceGiven] = useState(false);
  const [wasPutOff] = useState(isInvitePutOff);
  const [isPutOff, setIsPutOff] = useState(false);

  const { street, town } = splitHome(housing);
  const price = priceText(details, isRented(details, goal));
  const size = homeSummary(details, isNew);
  const isPriceUnknown = details.price === null && details.surface === null;
  const isCompared = details.price !== null && details.surface !== null;
  const isInvited =
    !isToCheck &&
    answers === "none" &&
    details.price !== null &&
    aids !== null &&
    aids !== "error" &&
    !wasPutOff &&
    !isPutOff;
  const describePrice = (): Fact => {
    if (goal === "rent" && !isPriceUnknown) return rentFact(details, energy);
    if (area === "loading" && isCompared) return { value: "Recherche…" };
    return priceFact(housing, typeof area === "string" ? null : area);
  };
  const facts: Record<Topic, Fact | null> = {
    trajets: tripsFact(housing, people),
    // These two depend on what is still to be checked.
    prix: isToCheck ? null : describePrice(),
    aides:
      isToCheck || isInvited || goal === "rent"
        ? null
        : answers === "error"
          ? { value: "Vos réponses n'ont pas pu être chargées" }
          : factOf(aids, (found) => (answers === "none" ? ASK_FOR_AIDS : aidsFact(found))),
    ecoles: isRough ? WAITING : factOf(schools, schoolsFact),
    autour: isRough ? WAITING : aroundFact(nearest, poiGroups),
    lieux: placesFact(myPlaces, housing),
    annonce: listingFact(details),
  };
  const isUnsaved = (topic: Topic) =>
    (topic === "prix" && !isPriceUnknown && hasPriceDraft(draft)) ||
    (topic === "annonce" && hasListingDraft(draft));

  return (
    <>
      <div className="flex min-h-12 items-center justify-between gap-5 pr-5 pl-3.5">
        <UpLink
          to={{ space: "homes" }}
          aria-label="Retour aux logements"
          className="mr-auto xl:hidden"
        >
          Logements
        </UpLink>
        {details.listingUrl && (
          <a
            href={details.listingUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={cn(LINK_CLASS, "xl:pl-1.5")}
          >
            <ExternalLink aria-hidden className="size-4" />
            Annonce
          </a>
        )}
        <ViewLink to={{ space: "map", home: id }} className={cn(LINK_CLASS, "md:hidden")}>
          <MapPin aria-hidden className="size-4.5" />
          Carte
        </ViewLink>
        {/* Beside the list, there is nothing to go back to. */}
        <CloseLink
          to={{ space: "homes" }}
          aria-label="Fermer la fiche"
          className="-mr-3 ml-auto hidden xl:flex"
        />
      </div>
      <div className="flex flex-col px-5 pb-4">
        <PageTitle key={housing.resolvedAddress} takesFocus={!closedTopic && !(wasPlacing && housing.locationMeters !== null)}>
          {street}
        </PageTitle>
        {town && <p className="text-[15px] text-muted-foreground">{town}</p>}
        {housing.locationMeters !== null && (
          <ApproximatePlace housing={housing} canLocate={hasZone} takesFocus={wasPlacing} />
        )}
        {!isToCheck && (
          <div className="flex flex-wrap items-center justify-between gap-x-3">
            {(price || size) && (
              <span className="text-[15px]">
                {price && <b className="text-lg">{price}</b>}
                {price && size && " · "}
                {size}
              </span>
            )}
            <StatusSelect {...sheet} />
          </div>
        )}
        {timesOutdated ? (
          <div className="flex flex-col items-start text-sm text-muted-foreground">
            {hasZone && <Verdict housing={housing} limits={limits} people={people} />}
            Trajets calculés avec vos anciens réglages.
            {hasZone && (
              <Recompute text="Recalculer" housing={housing} onRecompute={sheet.onRecompute} />
            )}
          </div>
        ) : (
          <TripSummary housing={housing} limits={limits} people={people} />
        )}
      </div>
      {isToCheck && (
        <section aria-labelledby={`${id}-read`} className="mx-5 mb-5 rounded-xl bg-muted p-4">
          <h3 id={`${id}-read`} className="font-heading text-lg font-bold">
            D&apos;après l&apos;annonce
          </h3>
          <p className="pt-0.5 pb-3 text-[15px] text-muted-foreground">
            {goal === "rent"
              ? "Vérifiez le loyer et la surface."
              : "Vérifiez : le prix et vos aides en dépendent."}
          </p>
          <PriceForm
            {...sheet}
            isAsking
            onSaved={() => {
              setIsPriceGiven(true);
              sheet.onChecked();
            }}
          />
        </section>
      )}
      {isPriceUnknown && !isToCheck && (
        <section aria-labelledby={`${id}-price`} className="border-t border-border px-5 py-4">
          <h3 id={`${id}-price`} className="pb-3 font-bold">
            Que dit l&apos;annonce ?
          </h3>
          <PriceForm {...sheet} isAsking onSaved={() => setIsPriceGiven(true)} />
        </section>
      )}
      {isInvited && (
        <AidsInvite
          housing={housing}
          takesFocus={closedTopic === "aides"}
          onPutOff={() => {
            putOffInvite();
            setIsPutOff(true);
          }}
        />
      )}
      <ul className="border-b border-border md:border-b-0">
        {TOPICS.map(({ topic, Icon, title }) => {
          const fact = facts[topic];
          return (
            fact && (
              <LineLink
                key={topic}
                to={{ space: "homes", home: id, ...(fact === WAITING ? { isPlacing: true } : { topic }) }}
                Icon={Icon}
                title={title}
                {...fact}
                {...(isUnsaved(topic) && { more: "Saisie non enregistrée" })}
                takesFocus={
                  topic === closedTopic ||
                  (topic === "prix" && isPriceGiven) ||
                  (topic === "aides" && isPutOff)
                }
              />
            )
          );
        })}
      </ul>
      <div className="border-b border-border md:border-t md:border-b-0">
        <ActionLine Icon={Share2} onClick={onShare}>
          Partager
        </ActionLine>
        <RemoveHousing onRemove={onRemove} />
      </div>
    </>
  );
}
