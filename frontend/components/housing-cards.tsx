"use client";

import { TripLine, Verdict } from "@/components/trip-diagram";
import { buttonVariants } from "@/components/ui/button";
import { ViewLink } from "@/components/view-link";
import { isRented, type Goal } from "@/lib/goal";
import { splitHome, type HousingMarker } from "@/lib/housing";
import { homeSummary, HOUSING_STATUS_LABELS, priceText } from "@/lib/housing-details";
import type { Person } from "@/lib/people";
import { buzz, isCalm, useTouch } from "@/lib/use-touch";
import { cn } from "@/lib/utils";
import { go } from "@/lib/view";
import { useEffect, useId, useRef } from "react";

// How far up a card is pulled to become the sheet.
const FAR = 60;

type CardProps = {
  housing: HousingMarker;
  people: [Person, Person];
  limits: [number, number];
  goal: Goal | null;
  className: string;
};

function HousingCard({ housing, people, limits, goal, className }: CardProps) {
  const id = useId();
  const ref = useRef<HTMLElement>(null);
  const { details, isNew, timesOutdated, inZone } = housing;
  const { street, town } = splitHome(housing);
  const sheet = { space: "homes", home: housing.id } as const;

  // Drawn without React, which would be too slow to follow a finger.
  function place(distance: number, isFollowed: boolean) {
    ref.current!.style.transition = isFollowed ? "none" : "";
    ref.current!.style.transform = distance ? `translateY(${distance}px)` : "";
  }
  useTouch(ref, {
    axis: "y",
    follows: (distance) => distance < 0,
    onMove: (distance) => place(Math.min(distance, 0), true),
    onEnd(distance) {
      place(0, false);
      if (distance > -FAR) return;
      buzz();
      go(sheet);
    },
  });

  return (
    <section
      ref={ref}
      aria-labelledby={id}
      className={cn("transition-transform duration-240 motion-reduce:transition-none", className)}
    >
      <div aria-hidden className="mx-auto -mt-2 -mb-1.5 h-1 w-9 rounded-full bg-input/60" />
      <div>
        <div className="flex items-baseline justify-between gap-3">
          <h2 id={id} className="font-bold">
            {street}
          </h2>
          <b className="shrink-0 empty:hidden">{priceText(details, isRented(details, goal))}</b>
        </div>
        <p className="flex justify-between gap-3 text-sm text-muted-foreground empty:hidden">
          {homeSummary(details, isNew, town)}
          {details.status && (
            <span className="ml-auto shrink-0">{HOUSING_STATUS_LABELS[details.status]}</span>
          )}
        </p>
      </div>
      {timesOutdated ? (
        <p className="text-sm text-muted-foreground">Trajets calculés avec vos anciens réglages.</p>
      ) : (
        <>
          <TripLine housing={housing} limits={limits} people={people} />
          {!inZone && <Verdict housing={housing} limits={limits} people={people} />}
        </>
      )}
      <ViewLink to={sheet} draggable={false} className={buttonVariants()}>
        Ouvrir la fiche
        <span className="sr-only"> : {street}</span>
      </ViewLink>
    </section>
  );
}

type HousingCardsProps = Omit<CardProps, "housing"> & {
  // In the order of the list.
  housings: HousingMarker[];
  // The one touched on the map, or whose card is in the middle.
  chosen: string;
  onChoose: (id: string) => void;
};

// Over the map of a phone, where a sheet would hide the map. One slides to the next.
export function HousingCards({ housings, chosen, onChoose, ...card }: HousingCardsProps) {
  const ref = useRef<HTMLUListElement>(null);
  // Where it is going by itself, past the cards in between.
  const goalRef = useRef<string>(null);
  const order = housings.map(({ id }) => id).join();

  const cardOf = (id: string) => ref.current!.children[housings.findIndex((h) => h.id === id)] as HTMLElement;
  // How far the row is scrolled when this card is in the middle, or as near as it can be.
  function leftOf(id: string) {
    const { clientWidth, scrollWidth } = ref.current!;
    const { offsetLeft, offsetWidth } = cardOf(id);
    return Math.max(0, Math.min(offsetLeft - (clientWidth - offsetWidth) / 2, scrollWidth - clientWidth));
  }
  const gapTo = (id: string) => Math.abs(leftOf(id) - ref.current!.scrollLeft);
  const nearest = () => housings.reduce((best, h) => (gapTo(h.id) < gapTo(best) ? h.id : best), chosen);

  useEffect(() => {
    if (nearest() === chosen) return;
    const isMoving = goalRef.current !== null;
    goalRef.current = chosen;
    ref.current!.scrollTo({
      left: leftOf(chosen),
      behavior: isMoving || isCalm() ? "instant" : "smooth",
    });
    // Only for another one, or when they change places.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chosen, order]);

  function handleScroll() {
    const id = nearest();
    if (goalRef.current !== null) {
      if (gapTo(goalRef.current) < 2) goalRef.current = null;
    } else if (id !== chosen) {
      onChoose(id);
    }
  }

  return (
    <ul
      ref={ref}
      aria-label="Logements"
      onScroll={handleScroll}
      onTouchStart={() => (goalRef.current = null)}
      // With room above, where a card is pulled.
      className="-mt-40 flex snap-x snap-mandatory [scrollbar-width:none] items-end gap-2 overflow-x-auto px-3 pt-40 pb-1"
    >
      {housings.map((housing) => (
        <li
          key={housing.id}
          className={cn(
            "pointer-events-auto shrink-0 snap-center",
            housings.length > 1 ? "w-[calc(100%-2rem)]" : "w-full"
          )}
        >
          <HousingCard housing={housing} {...card} />
        </li>
      ))}
    </ul>
  );
}
