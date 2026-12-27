"use client";

import { ACTION_LINE, ActionLine } from "@/components/action-line";
import { FieldError } from "@/components/field-error";
import { PersonBadge } from "@/components/person-badge";
import { Chip } from "@/components/poi-types";
import { RemoveHousing, type OnRemove } from "@/components/remove-housing";
import { Verdict } from "@/components/trip-diagram";
import { ViewLink } from "@/components/view-link";
import { isRented, type Goal } from "@/lib/goal";
import { routeOf } from "@/lib/home-facts";
import { splitHome, type HousingMarker } from "@/lib/housing";
import {
  homeSummary,
  HOUSING_STATUS_LABELS,
  priceText,
  type HousingStatus,
} from "@/lib/housing-details";
import type { Person } from "@/lib/people";
import { tripTimes } from "@/lib/trip";
import type { View } from "@/lib/view";
import { Drawer } from "@base-ui/react/drawer";
import { ExternalLink, MapPin, Share2 } from "lucide-react";
import { useId, useRef, useState } from "react";

type TripsProps = { housing: HousingMarker; people: [Person, Person]; limits: [number, number] };

function Trips({ housing, people, limits }: TripsProps) {
  if (housing.timesOutdated) {
    return (
      <p className="text-sm text-muted-foreground">Trajets calculés avec vos anciens réglages.</p>
    );
  }
  return (
    <>
      {tripTimes(housing).map((minutes, i) => {
        const trip = housing.itineraries[i];
        return (
          <p key={i} className="flex items-center gap-2.5 text-[15px]">
            <PersonBadge person={people[i]} index={i as 0 | 1} />
            <span className="min-w-0 flex-1">
              {people[i].label}
              {trip && `, ${routeOf(trip)}`}
            </span>
            <b className="shrink-0 tabular-nums">{minutes} min</b>
          </p>
        );
      })}
      <Verdict housing={housing} limits={limits} people={people} />
    </>
  );
}

type StatusProps = Pick<ContentProps, "housing" | "onStatus">;

function Status({ housing, onStatus }: StatusProps) {
  const id = useId();
  const [isKept, setIsKept] = useState(false);
  const { status } = housing.details;

  // The one it has is taken off.
  async function choose(chosen: HousingStatus) {
    setIsKept(false);
    setIsKept(!(await onStatus(chosen === status ? null : chosen)));
  }

  return (
    <div className="flex flex-col gap-2 px-5 pt-1 pb-4">
      <p id={id} className="text-sm text-muted-foreground">
        Statut
      </p>
      <div role="group" aria-labelledby={id} className="flex flex-wrap gap-2">
        {Object.entries(HOUSING_STATUS_LABELS).map(([value, label]) => (
          <Chip
            key={value}
            aria-pressed={value === status}
            onClick={() => choose(value as HousingStatus)}
            className="text-foreground"
          >
            {label}
          </Chip>
        ))}
      </div>
      <FieldError>{isKept ? "Le statut n'a pas pu être enregistré. Réessayez." : null}</FieldError>
    </div>
  );
}

type ContentProps = TripsProps & {
  goal: Goal | null;
  // Where the map shows it.
  to: View;
  // Resolves to false when it could not be saved.
  onStatus: (status: HousingStatus | null) => Promise<boolean>;
  onShare: () => void;
  onRemove: OnRemove;
  onClose: () => void;
};

type HousingMenuProps = Omit<ContentProps, "housing"> & {
  // None when it is closed.
  housing: HousingMarker | undefined;
};

// What there is to know and to do about a housing without opening its sheet: a long press on it,
// or a right click.
export function HousingMenu({ housing, onClose, ...content }: HousingMenuProps) {
  // Still there while it goes away.
  const [last, setLast] = useState(housing);
  if (housing && housing !== last) setLast(housing);
  const titleRef = useRef<HTMLHeadingElement>(null);
  if (!last) return null;

  const { details, isNew } = last;
  const { street, town } = splitHome(last);
  const summary = [homeSummary(details, isNew, town), priceText(details, isRented(details, content.goal))];

  return (
    <Drawer.Root open={housing !== undefined} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <Drawer.Portal>
        <Drawer.Backdrop className="fixed inset-0 z-30 bg-foreground/45 opacity-[calc(1-var(--drawer-swipe-progress))] transition-opacity duration-300 data-ending-style:opacity-0 data-starting-style:opacity-0 data-swiping:duration-0 motion-reduce:transition-none" />
        <Drawer.Viewport className="fixed inset-0 z-30 flex items-end md:p-4">
          <Drawer.Popup
            initialFocus={titleRef}
            className="max-h-[88dvh] w-full transform-[translateY(var(--drawer-swipe-movement-y))] touch-auto overflow-y-auto overscroll-contain rounded-t-2xl bg-card pb-[calc(--spacing(2)+var(--covered))] outline-none transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] data-ending-style:transform-[translateY(110%)] data-starting-style:transform-[translateY(110%)] data-swiping:duration-0 data-swiping:select-none motion-reduce:transition-none md:w-93 md:rounded-2xl"
          >
            <div aria-hidden className="mx-auto mt-2 h-1 w-9 rounded-full bg-input/60" />
            <Drawer.Content>
              <div className="flex flex-col gap-1.5 px-5 pt-3 pb-3">
                <div className="pb-1">
                  <Drawer.Title
                    ref={titleRef}
                    tabIndex={-1}
                    className="font-heading text-xl leading-tight font-bold text-balance outline-none"
                  >
                    {street}
                  </Drawer.Title>
                  <p className="text-[15px] text-muted-foreground">{summary.filter(Boolean).join(" · ")}</p>
                </div>
                <Trips housing={last} people={content.people} limits={content.limits} />
              </div>
              <Status housing={last} onStatus={content.onStatus} />
              <div className="border-t border-border">
                <ViewLink to={content.to} onFollow={onClose} className={ACTION_LINE}>
                  <MapPin aria-hidden />
                  Voir sur la carte
                </ViewLink>
                {details.listingUrl && (
                  <a
                    href={details.listingUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={onClose}
                    className={ACTION_LINE}
                  >
                    <ExternalLink aria-hidden />
                    Ouvrir l&apos;annonce
                  </a>
                )}
                <ActionLine
                  Icon={Share2}
                  onClick={() => {
                    onClose();
                    content.onShare();
                  }}
                >
                  Partager
                </ActionLine>
              </div>
              <div className="border-t border-border">
                <RemoveHousing key={last.id} onRemove={content.onRemove} />
              </div>
            </Drawer.Content>
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
