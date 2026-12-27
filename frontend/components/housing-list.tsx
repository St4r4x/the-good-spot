"use client";

import { Recompute, type OnRecompute } from "@/components/recompute";
import { SlideRow, wereSlidesShown } from "@/components/slide-row";
import { PageTitle } from "@/components/sub-page";
import { TripLine, Verdict } from "@/components/trip-diagram";
import { buttonVariants } from "@/components/ui/button";
import { ViewLink } from "@/components/view-link";
import type { BuyerAnswers, SavedAnswers } from "@/lib/buyer";
import { isRented, type Goal } from "@/lib/goal";
import { aidsFact } from "@/lib/home-facts";
import {
  HOUSING_SORT_LABELS,
  housingOrder,
  splitHome,
  type HousingMarker,
  type HousingSort,
} from "@/lib/housing";
import {
  homeSummary,
  HOUSING_STATUS_LABELS,
  nextStep,
  priceText,
  type HousingStatus,
} from "@/lib/housing-details";
import type { Person } from "@/lib/people";
import { priceLabel } from "@/lib/prices";
import { useFocus } from "@/lib/use-focus";
import { useGlide } from "@/lib/use-glide";
import { useAids, usePrices } from "@/lib/use-home";
import { useMedia } from "@/lib/use-media";
import { isCalm } from "@/lib/use-touch";
import { cn } from "@/lib/utils";
import { Check, Euro, HandCoins, Plus, Undo2, X, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";

type FactLineProps = { Icon: LucideIcon; isStrong?: boolean; children: ReactNode };

function FactLine({ Icon, isStrong, children }: FactLineProps) {
  return (
    <p
      className={cn(
        "flex min-h-5 items-start gap-2 text-sm",
        isStrong ? "font-semibold" : "text-muted-foreground"
      )}
    >
      <Icon aria-hidden className="mt-0.5 size-4 shrink-0" />
      {children}
    </p>
  );
}

type PriceLineProps = { housing: HousingMarker; goal: Goal | null };

function PriceLine({ housing, goal }: PriceLineProps) {
  const area = usePrices(housing, housing.isNew ? "new" : "old", goal);
  // Its line is kept until then, so that the list does not move.
  if (area === "loading") return <FactLine Icon={Euro}>{null}</FactLine>;
  const label = area && area !== "error" && priceLabel(housing, area);
  return label ? <FactLine Icon={Euro}>{label}</FactLine> : null;
}

function AidLine({ housing, goal, answers }: PriceLineProps & { answers: BuyerAnswers }) {
  const aids = useAids(housing, answers, goal);
  if (aids === "loading") return <FactLine Icon={HandCoins}>{null}</FactLine>;
  if (!aids || aids === "error") return null;
  const { value, hasPtz } = aidsFact(aids);
  return (
    <FactLine Icon={HandCoins} isStrong={hasPtz}>
      {value}
    </FactLine>
  );
}

type RowProps = {
  housing: HousingMarker;
  people: [Person, Person];
  limits: [number, number];
  hasZone: boolean;
  goal: Goal | null;
  answers: SavedAnswers;
  isOpened: boolean;
  isJustClosed: boolean;
  // Where it is in the list, which can change while it is open.
  position: number;
  onRecompute: OnRecompute;
  // What sliding it leads to.
  onStatus: (housing: HousingMarker, status: HousingStatus | null) => void;
  // What else there is to do with it.
  onMenu: (id: string) => void;
  isShowingSlides: boolean;
  onSlidesShown: () => void;
};

function HousingRow({
  housing,
  people,
  limits,
  hasZone,
  goal,
  answers,
  isOpened,
  isJustClosed,
  position,
  onRecompute,
  onStatus,
  onMenu,
  isShowingSlides,
  onSlidesShown,
}: RowProps) {
  const { id, resolvedAddress, details, isNew, timesOutdated } = housing;
  const { street, town } = splitHome(housing);
  const linkRef = useFocus<HTMLAnchorElement>(isJustClosed);
  const rowRef = useRef<HTMLLIElement>(null);
  const isForRent = isRented(details, goal);
  const price = priceText(details, isForRent);
  const summary = homeSummary(details, isNew, town);
  const isKnown = details.price !== null && details.surface !== null;
  const isRejected = details.status === "rejected";
  const next = nextStep(details.status);

  // It can have been opened from the map, or moved by a new price.
  useEffect(() => {
    if (isOpened) rowRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [isOpened, position]);

  return (
    <SlideRow
      ref={rowRef}
      right={
        next && {
          label: next.label,
          Icon: isRejected ? Undo2 : Check,
          onSlide: () => onStatus(housing, next.status),
        }
      }
      left={isRejected ? null : { label: "Écarter", Icon: X, onSlide: () => onStatus(housing, "rejected") }}
      onHold={() => onMenu(id)}
      isShowing={isShowingSlides}
      onShown={onSlidesShown}
      className={cn("flex flex-col gap-1.5 px-5 py-3.5 hover:bg-muted", isOpened && "bg-muted")}
    >
      <div className="flex items-baseline gap-3">
        {/* Its link covers the whole row. */}
        <ViewLink
          ref={linkRef}
          to={{ space: "homes", home: id }}
          title={resolvedAddress}
          draggable={false}
          aria-current={isOpened || undefined}
          className={cn(
            "min-w-0 flex-1 font-bold outline-none after:absolute after:inset-0 focus-visible:after:ring-3 focus-visible:after:ring-ring/50 focus-visible:after:ring-inset",
            isRejected && "text-muted-foreground"
          )}
        >
          {street}
        </ViewLink>
        {price && <b className="shrink-0 tabular-nums">{price}</b>}
      </div>
      {(summary || details.status) && (
        <p className="-mt-1 flex justify-between gap-3 text-sm text-muted-foreground">
          {summary}
          {details.status && (
            <span className="ml-auto shrink-0">{HOUSING_STATUS_LABELS[details.status]}</span>
          )}
        </p>
      )}
      {timesOutdated ? (
        <div className="flex flex-col text-sm text-muted-foreground">
          {/* Until a zone is computed, the saved status is about the previous workplaces. */}
          {hasZone && <Verdict housing={housing} limits={limits} people={people} />}
          Trajets calculés avec vos anciens réglages.
          {hasZone && (
            <Recompute
              text="Recalculer"
              housing={housing}
              onRecompute={onRecompute}
              className="relative self-start"
            />
          )}
        </div>
      ) : (
        <>
          <TripLine housing={housing} limits={limits} people={people} />
          <Verdict housing={housing} limits={limits} people={people} />
        </>
      )}
      {isKnown && !isForRent && <PriceLine housing={housing} goal={goal} />}
      {typeof answers === "object" && <AidLine housing={housing} goal={goal} answers={answers} />}
    </SlideRow>
  );
}

type HousingListProps = Pick<RowProps, "onRecompute" | "onStatus" | "onMenu"> & {
  housings: HousingMarker[];
  sort: HousingSort;
  onSortChange: (sort: HousingSort) => void;
  // When those of before could not be loaded.
  error: string | null;
  people: [Person, Person];
  limits: [number, number];
  hasZone: boolean;
  goal: Goal | null;
  answers: SavedAnswers;
  // Whose sheet is open, or was until now.
  openedId?: string;
  closedId?: string;
  // Nothing covers it.
  isShown: boolean;
  takesFocus: boolean;
  // With the form to test another one. Otherwise that is on another page.
  isBesideMap: boolean;
  children: ReactNode;
};

export function HousingList({
  housings,
  sort,
  onSortChange,
  error,
  openedId,
  closedId,
  isShown,
  takesFocus,
  isBesideMap,
  children,
  ...row
}: HousingListProps) {
  const count = `${housings.length} logement${housings.length > 1 ? "s" : ""}`;
  const listRef = useRef<HTMLUListElement>(null);
  const sorted = housingOrder(housings, sort).map((i) => housings[i]);
  const notePlaces = useGlide(listRef, sorted.map(({ id }) => id).join());
  const isTouched = useMedia("(pointer: coarse)");
  const [areSlidesKnown, setAreSlidesKnown] = useState(() => wereSlidesShown() || isCalm());
  const showing =
    isShown && isTouched && !areSlidesKnown
      ? sorted.find(({ details: { status } }) => status !== "rejected" && nextStep(status))
      : undefined;

  return (
    <>
      {isBesideMap ? (
        <div className="flex flex-col gap-3 px-5 pt-4 pb-2">
          {children}
          {housings.length > 0 && <h2 className="font-bold">{count}</h2>}
        </div>
      ) : (
        <div className="flex items-center justify-between gap-3 px-5 pt-4 pb-2">
          <PageTitle takesFocus={takesFocus}>{housings.length ? count : "Logements"}</PageTitle>
          <ViewLink to={{ space: "test" }} className={buttonVariants()}>
            <Plus aria-hidden />
            Tester
          </ViewLink>
        </div>
      )}
      {error && (
        <p role="alert" className="px-5 pb-3 text-sm text-destructive">
          {error}
        </p>
      )}
      {!isBesideMap && !error && housings.length === 0 && (
        <p className="px-5 text-sm text-muted-foreground">
          Testez l&apos;adresse d&apos;une annonce : vous la retrouverez ici, avec vos deux trajets.
        </p>
      )}
      {housings.length > 1 && (
        <label className="flex items-center gap-1 px-5 text-sm text-muted-foreground">
          <span className="shrink-0">Trier par</span>
          <select
            value={sort}
            onChange={(e) => onSortChange(e.target.value as HousingSort)}
            className="h-11 min-w-0 cursor-pointer rounded-lg bg-card font-semibold text-primary outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {Object.entries(HOUSING_SORT_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {value === "price" && row.goal === "rent" ? "Loyer" : label}
              </option>
            ))}
          </select>
        </label>
      )}
      <ul
        ref={listRef}
        onPointerDownCapture={notePlaces}
        className="border-b border-border empty:hidden"
      >
        {sorted.map((housing, position) => (
          <HousingRow
            key={housing.id}
            housing={housing}
            isOpened={housing.id === openedId}
            isJustClosed={housing.id === closedId}
            position={position}
            isShowingSlides={housing === showing}
            onSlidesShown={() => setAreSlidesKnown(true)}
            {...row}
          />
        ))}
      </ul>
    </>
  );
}
