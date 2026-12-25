"use client";

import { FIELD_CLASS, HousingDetails } from "@/components/housing-details";
import { Label } from "@/components/ui/label";
import {
  gapMinutes,
  HOUSING_SORT_LABELS,
  housingOrder,
  totalMinutes,
  type HousingMarker,
  type HousingSort,
} from "@/lib/housing";
import type { HousingDetails as Details } from "@/lib/housing-details";
import type { NearestPoi } from "@/lib/pois";
import { poiLabel } from "@/lib/pois";
import { cn } from "@/lib/utils";
import { CircleAlert, CircleCheck, GraduationCap, RefreshCw, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

type HousingListProps = {
  items: HousingMarker[];
  nearestSchools: (NearestPoi | null)[];
  onRemove: (index: number) => void;
  onFocus: (index: number) => void;
  onRecompute: (index: number) => void;
  onSaveDetails: (id: string, details: Details) => Promise<boolean>;
  hasZone: boolean;
  isLoading: boolean;
};

export function HousingList({
  items,
  nearestSchools,
  onRemove,
  onFocus,
  onRecompute,
  onSaveDetails,
  hasZone,
  isLoading,
}: HousingListProps) {
  const itemRefs = useRef<(HTMLLIElement | null)[]>([]);
  const previousCount = useRef(items.length);
  const [openId, setOpenId] = useState<string | null>(null);
  const [sort, setSort] = useState<HousingSort>("added");
  // A new object for each saved sheet, so that saving twice is noticed.
  const [lastSaved, setLastSaved] = useState<{ index: number } | null>(null);

  // The list sits at the bottom of a scrolling panel: a housing that was just
  // tested would otherwise appear out of view.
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
  // The callbacks and nearestSchools use the index in `items`.
  const order = housingOrder(items, sort).map((i) => ({ h: items[i], i }));
  return (
    <section
      aria-labelledby="housing-list-title"
      className="flex flex-col gap-3 border-t border-border px-4 py-4"
    >
      <h2 id="housing-list-title" className="text-sm font-semibold text-foreground">
        Vos logements ({items.length})
      </h2>
      {items.length > 1 && (
        <div className="flex items-center gap-2">
          <Label htmlFor="housing-sort" className="shrink-0">
            Trier par
          </Label>
          <select
            id="housing-sort"
            value={sort}
            onChange={(e) => setSort(e.target.value as HousingSort)}
            className={cn(FIELD_CLASS, "h-8")}
          >
            {Object.entries(HOUSING_SORT_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
      )}
      <ul className="flex flex-col gap-2">
        {order.map(({ h, i }) => (
          <li
            key={h.id ?? `${h.lat},${h.lon},${i}`}
            ref={(element) => {
              itemRefs.current[i] = element;
            }}
            className="scroll-mb-4 rounded-lg border border-border p-2.5 text-sm"
          >
            <div className="flex items-start justify-between gap-2">
              <button
                type="button"
                onClick={() => onFocus(i)}
                className={cn(
                  "cursor-pointer text-left font-medium transition-colors duration-150 hover:text-primary motion-reduce:transition-none",
                  h.details.status === "rejected" && "text-muted-foreground"
                )}
              >
                {h.resolvedAddress}
              </button>
              <button
                type="button"
                onClick={() => onRemove(i)}
                aria-label={`Supprimer ${h.resolvedAddress}`}
                className="cursor-pointer p-1 text-muted-foreground transition-colors duration-150 hover:text-destructive motion-reduce:transition-none"
              >
                <X aria-hidden className="size-4" />
              </button>
            </div>
            {/* Until a zone is computed, an outdated housing's saved status is
                about the previous workplaces. */}
            {(hasZone || !h.timesOutdated) && (
              <p
                className={cn(
                  "mt-1 flex items-center gap-1 text-xs font-medium",
                  h.inZone ? "text-primary" : "text-muted-foreground"
                )}
              >
                {h.inZone ? (
                  <CircleCheck aria-hidden className="size-3.5" />
                ) : (
                  <CircleAlert aria-hidden className="size-3.5" />
                )}
                {h.inZone ? "Dans la zone" : "Hors zone"}
              </p>
            )}
            {h.timesOutdated ? (
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                <span>Trajets calculés avec vos anciens réglages.</span>
                {hasZone && (
                  <button
                    type="button"
                    onClick={() => onRecompute(i)}
                    disabled={isLoading}
                    aria-label={`Recalculer les trajets de ${h.resolvedAddress}`}
                    className="flex min-h-11 cursor-pointer items-center gap-1 font-medium text-primary hover:underline disabled:cursor-default disabled:opacity-50 md:min-h-6"
                  >
                    <RefreshCw aria-hidden className="size-3.5" />
                    Recalculer
                  </button>
                )}
              </div>
            ) : (
              <div className="mt-0.5 text-xs text-muted-foreground">
                <p>
                  Lieu 1 : {h.timeToWork1Minutes} min · Lieu 2 : {h.timeToWork2Minutes} min
                </p>
                <p>
                  Total : {totalMinutes(h)} min · Écart : {gapMinutes(h)} min
                </p>
              </div>
            )}
            {nearestSchools[i] && (
              <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                <GraduationCap aria-hidden className="size-3.5 shrink-0" />
                École la plus proche : {poiLabel(nearestSchools[i]!.poi)}, à{" "}
                {nearestSchools[i]!.distanceMeters} m
              </p>
            )}
            {h.id && (
              <HousingDetails
                housing={h}
                open={openId === h.id}
                onToggle={() => setOpenId(openId === h.id ? null : h.id!)}
                onSave={async (details) => {
                  const saved = await onSaveDetails(h.id!, details);
                  if (saved && sort !== "added") setLastSaved({ index: i });
                  return saved;
                }}
              />
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
