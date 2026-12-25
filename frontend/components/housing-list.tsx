"use client";

import { HousingDetails } from "@/components/housing-details";
import { TripDiagram } from "@/components/trip-diagram";
import type { HousingMarker } from "@/lib/housing";
import type { HousingDetails as Details } from "@/lib/housing-details";
import type { Person } from "@/lib/people";
import type { NearestPoi } from "@/lib/pois";
import { poiLabel } from "@/lib/pois";
import { byBalance, tripTimes, tripVerdict } from "@/lib/trip";
import { cn } from "@/lib/utils";
import { ChevronDown, GraduationCap, RefreshCw, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

type HousingListProps = {
  items: HousingMarker[];
  nearestSchools: (NearestPoi | null)[];
  people: [Person, Person];
  limits: [number, number];
  // Folded, only the number of housings is shown (mobile).
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRemove: (index: number) => void;
  onFocus: (index: number) => void;
  onRecompute: (index: number) => void;
  onSaveDetails: (id: string, details: Details) => Promise<boolean>;
  hasZone: boolean;
  isLoading: boolean;
};

const ICON_BUTTON =
  "flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors duration-150 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 motion-reduce:transition-none";

export function HousingList({
  items,
  nearestSchools,
  people,
  limits,
  open,
  onOpenChange,
  onRemove,
  onFocus,
  onRecompute,
  onSaveDetails,
  hasZone,
  isLoading,
}: HousingListProps) {
  const id = useId();
  const newestRef = useRef<HTMLLIElement>(null);
  const previousCount = useRef(items.length);
  const [openId, setOpenId] = useState<string | null>(null);
  const [sort, setSort] = useState<"balance" | "newest">("balance");

  // Wherever sorting puts it, a housing that was just tested must be seen.
  useEffect(() => {
    if (items.length > previousCount.current) {
      newestRef.current?.scrollIntoView?.({ block: "nearest" });
    }
    previousCount.current = items.length;
  }, [items.length]);

  if (items.length === 0) return null;
  const order = sort === "balance" ? byBalance(items) : items.map((_, i) => i).reverse();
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
          <select
            aria-label="Trier les logements"
            value={sort}
            onChange={(e) => setSort(e.target.value as typeof sort)}
            className={cn(
              "h-11 cursor-pointer rounded-lg bg-card text-right text-sm font-semibold text-primary focus-visible:ring-3 focus-visible:ring-ring/50 md:block",
              !open && "hidden"
            )}
          >
            <option value="balance">Trajets équilibrés d&apos;abord</option>
            <option value="newest">Derniers testés d&apos;abord</option>
          </select>
        )}
      </div>
      <ul id={`${id}-list`} className={cn("md:block", !open && "hidden")}>
        {order.map((i) => {
          const h = items[i];
          const isOpen = h.id !== undefined && openId === h.id;
          // Until a zone is computed, an outdated housing's saved status is
          // about the previous workplaces.
          const verdict = (hasZone || !h.timesOutdated) && (
            <span className={h.inZone ? "text-primary" : "text-destructive"}>
              {tripVerdict(h, limits, people)}
            </span>
          );
          return (
            <li
              key={h.id ?? `${h.lat},${h.lon},${i}`}
              ref={i === items.length - 1 ? newestRef : undefined}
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
                    <span className="font-semibold">{verdict}</span>
                    <span>Trajets calculés avec vos anciens réglages.</span>
                    {hasZone && (
                      <button
                        type="button"
                        onClick={() => onRecompute(i)}
                        disabled={isLoading}
                        aria-label={`Recalculer les trajets de ${h.resolvedAddress}`}
                        className="flex min-h-11 cursor-pointer items-center gap-1 font-semibold text-primary hover:underline disabled:cursor-default disabled:opacity-50 md:min-h-7"
                      >
                        <RefreshCw aria-hidden className="size-3.5" />
                        Recalculer
                      </button>
                    )}
                  </div>
                ) : (
                  <>
                    <TripDiagram times={tripTimes(h)} limits={limits} people={people} />
                    <p className="flex items-baseline justify-between gap-2 text-xs font-semibold">
                      <span className="text-base font-bold tabular-nums">
                        <span className="sr-only">{people[0].label} : </span>
                        {h.timeToWork1Minutes} min
                      </span>
                      <span className="order-last text-base font-bold tabular-nums">
                        <span className="sr-only">{people[1].label} : </span>
                        {h.timeToWork2Minutes} min
                      </span>
                      {verdict}
                    </p>
                  </>
                )}
                {nearestSchools[i] && (
                  <p className="flex items-center gap-1 text-xs text-muted-foreground">
                    <GraduationCap aria-hidden className="size-3.5 shrink-0" />
                    École la plus proche : {poiLabel(nearestSchools[i]!.poi)}, à{" "}
                    {nearestSchools[i]!.distanceMeters} m
                  </p>
                )}
                {h.id && (
                  <HousingDetails
                    id={`${id}-${h.id}`}
                    housing={h}
                    open={isOpen}
                    onRemove={() => onRemove(i)}
                    onSave={(details) => onSaveDetails(h.id!, details)}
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
