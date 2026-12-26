"use client";

import { HomeSchools } from "@/components/home-schools";
import { HousingDetails } from "@/components/housing-details";
import { ItineraryLines, ItinerarySteps } from "@/components/itineraries";
import type { ShownPlace } from "@/components/map/isochrone-map";
import { MyPlaceTimes } from "@/components/my-place-times";
import { NearestPlaces } from "@/components/nearest-places";
import { PurchaseCheck, type Buyer } from "@/components/purchase-check";
import { TripSummary } from "@/components/trip-diagram";
import {
  gapMinutes,
  HOUSING_SORT_LABELS,
  housingOrder,
  totalMinutes,
  type HousingMarker,
  type HousingSort,
} from "@/lib/housing";
import type { HousingDetails as Details } from "@/lib/housing-details";
import type { MyPlace } from "@/lib/my-places";
import type { Person } from "@/lib/people";
import type { NearestPlace } from "@/lib/pois";
import { tripTimes, tripVerdict } from "@/lib/trip";
import { isUntraced } from "@/lib/trip-lines";
import { cn } from "@/lib/utils";
import { ChevronDown, RefreshCw, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

type HousingListProps = {
  items: HousingMarker[];
  nearest: NearestPlace[][];
  myPlaces: MyPlace[];
  people: [Person, Person];
  limits: [number, number];
  // Folded, only the number of housings is shown (mobile).
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRemove: (index: number) => void;
  onFocus: (index: number) => void;
  onShowPlace: (place: ShownPlace) => void;
  onRecompute: (index: number) => void;
  onSaveDetails: (id: string, details: Details) => Promise<boolean>;
  onSaveIsNew: (id: string, isNew: boolean) => Promise<boolean>;
  buyer: Buyer;
  hasZone: boolean;
  isLoading: boolean;
};

const ICON_BUTTON =
  "flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors duration-150 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 motion-reduce:transition-none";

type RecomputeProps = {
  text: string;
  label: string;
  onClick: () => void;
  disabled: boolean;
};

function Recompute({ text, label, onClick, disabled }: RecomputeProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className="flex min-h-11 cursor-pointer items-center gap-1 text-xs font-semibold text-primary hover:underline disabled:cursor-default disabled:opacity-50 md:min-h-7"
    >
      <RefreshCw aria-hidden className="size-3.5" />
      {text}
    </button>
  );
}

// What asking for the trips again would bring.
function missingTrips({ itineraries }: HousingMarker): string | null {
  if (itineraries.includes(null)) return "Chercher l'itinéraire";
  const isKnown = itineraries.every((trip) => trip && !isUntraced(trip));
  return isKnown ? null : "Dessiner les trajets";
}

export function HousingList({
  items,
  nearest,
  myPlaces,
  people,
  limits,
  open,
  onOpenChange,
  onRemove,
  onFocus,
  onShowPlace,
  onRecompute,
  onSaveDetails,
  onSaveIsNew,
  buyer,
  hasZone,
  isLoading,
}: HousingListProps) {
  const id = useId();
  const itemRefs = useRef<(HTMLLIElement | null)[]>([]);
  const previousCount = useRef(items.length);
  const [openId, setOpenId] = useState<string | null>(null);
  const [sort, setSort] = useState<HousingSort>("gap");
  // A new object for each saved sheet, so that saving twice is noticed.
  const [lastSaved, setLastSaved] = useState<{ index: number } | null>(null);

  // Wherever sorting puts it, a housing that was just tested must be seen.
  useEffect(() => {
    if (items.length > previousCount.current) {
      itemRefs.current[items.length - 1]?.scrollIntoView?.({ block: "nearest" });
    }
    previousCount.current = items.length;
  }, [items.length]);

  // Saving a price or a status can move the housing in the sorted list.
  useEffect(() => {
    if (lastSaved) itemRefs.current[lastSaved.index]?.scrollIntoView?.({ block: "nearest" });
  }, [lastSaved]);

  if (items.length === 0) return null;
  // The callbacks and `nearest` use the index in `items`.
  const order = housingOrder(items, sort);
  const count = `${items.length} logement${items.length > 1 ? "s" : ""}`;

  return (
    <div className="border-t border-border">
      <div className="flex min-h-12 items-center justify-between gap-2 px-4">
        <h2 className="font-heading text-base font-bold">
          <span className="hidden md:inline">{count}</span>
          <button
            type="button"
            aria-expanded={open}
            aria-controls={`${id}-list`}
            onClick={() => onOpenChange(!open)}
            className="flex min-h-12 cursor-pointer items-center gap-1.5 md:hidden"
          >
            {count}
            <ChevronDown
              aria-hidden
              className={cn(
                "size-5 text-muted-foreground transition-transform duration-200 motion-reduce:transition-none",
                !open && "rotate-180"
              )}
            />
          </button>
        </h2>
        {items.length > 1 && (
          <label
            className={cn(
              "min-w-0 items-center gap-1 text-sm text-muted-foreground md:flex",
              open ? "flex" : "hidden"
            )}
          >
            <span className="shrink-0">Trier par</span>
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as HousingSort)}
              className="h-11 min-w-0 cursor-pointer rounded-lg bg-card font-semibold text-primary focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              {Object.entries(HOUSING_SORT_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <ul id={`${id}-list`} className={cn("md:block", !open && "hidden")}>
        {order.map((i) => {
          const h = items[i];
          const isOpen = h.id !== undefined && openId === h.id;
          const lookupText = missingTrips(h);
          return (
            <li
              key={h.id ?? `${h.lat},${h.lon},${i}`}
              ref={(element) => {
                itemRefs.current[i] = element;
              }}
              className={cn(
                "flex flex-col gap-1 border-t border-border pb-3 text-sm",
                isOpen && "bg-muted"
              )}
            >
              <div className="flex items-center gap-1 pr-1 pl-4">
                <button
                  type="button"
                  onClick={() => onFocus(i)}
                  title="Voir sur la carte"
                  className={cn(
                    "min-h-11 flex-1 cursor-pointer py-1 text-left font-semibold transition-colors duration-150 hover:text-primary motion-reduce:transition-none",
                    h.details.status === "rejected" && "text-muted-foreground"
                  )}
                >
                  {h.resolvedAddress}
                </button>
                {h.id ? (
                  <button
                    type="button"
                    onClick={() => setOpenId(isOpen ? null : h.id!)}
                    aria-expanded={isOpen}
                    aria-controls={`${id}-${h.id}`}
                    aria-label={`${isOpen ? "Fermer" : "Ouvrir"} la fiche de ${h.resolvedAddress}`}
                    className={ICON_BUTTON}
                  >
                    <ChevronDown
                      aria-hidden
                      className={cn(
                        "size-5 transition-transform duration-150 motion-reduce:transition-none",
                        isOpen && "rotate-180"
                      )}
                    />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onRemove(i)}
                    aria-label={`Supprimer ${h.resolvedAddress}`}
                    className={ICON_BUTTON}
                  >
                    <X aria-hidden className="size-5" />
                  </button>
                )}
              </div>
              <div className="flex flex-col gap-1 px-4">
                {h.timesOutdated ? (
                  <div className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                    {/* Until a zone is computed, the saved status is about the
                        previous workplaces. */}
                    {hasZone && (
                      <span
                        className={cn(
                          "font-semibold",
                          h.inZone ? "text-primary" : "text-destructive"
                        )}
                      >
                        {tripVerdict(h, limits, people)}
                      </span>
                    )}
                    <span>Trajets calculés avec vos anciens réglages.</span>
                    {hasZone && (
                      <Recompute
                        text="Recalculer"
                        label={`Recalculer les trajets de ${h.resolvedAddress}`}
                        onClick={() => onRecompute(i)}
                        disabled={isLoading}
                      />
                    )}
                  </div>
                ) : (
                  <>
                    <TripSummary
                      times={tripTimes(h)}
                      limits={limits}
                      people={people}
                      verdict={tripVerdict(h, limits, people)}
                      isInZone={h.inZone}
                    />
                    {isOpen ? (
                      <ItinerarySteps itineraries={h.itineraries} times={tripTimes(h)} people={people} />
                    ) : (
                      <ItineraryLines itineraries={h.itineraries} />
                    )}
                    {hasZone && lookupText && (
                      <Recompute
                        text={lookupText}
                        label={`${lookupText} de ${h.resolvedAddress}`}
                        onClick={() => onRecompute(i)}
                        disabled={isLoading}
                      />
                    )}
                    <p className="text-center text-xs text-muted-foreground">
                      Total : {totalMinutes(h)} min · Écart : {gapMinutes(h)} min
                    </p>
                  </>
                )}
                <MyPlaceTimes places={myPlaces} housing={h} detailed={isOpen} />
                <NearestPlaces
                  places={nearest[i]}
                  detailed={isOpen}
                  onShow={(poi) => onShowPlace({ poi, housing: h })}
                />
                {isOpen && (
                  <PurchaseCheck
                    housing={h}
                    buyer={buyer}
                    onSaveIsNew={(isNew) => onSaveIsNew(h.id!, isNew)}
                  />
                )}
                {isOpen && (
                  <HomeSchools
                    housing={h}
                    onShow={(school) => onShowPlace({ school, housing: h })}
                  />
                )}
                {h.id && (
                  <HousingDetails
                    id={`${id}-${h.id}`}
                    housing={h}
                    open={isOpen}
                    onRemove={() => onRemove(i)}
                    onSave={async (details) => {
                      const saved = await onSaveDetails(h.id!, details);
                      if (saved && sort !== "added") setLastSaved({ index: i });
                      return saved;
                    }}
                  />
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
