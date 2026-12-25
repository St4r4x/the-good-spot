"use client";

import type { Poi, PoiGroup } from "@/lib/api";
import { POI_GROUPS_ORDER, POI_GROUP_ICONS, POI_GROUP_LABELS, sportsInZone } from "@/lib/pois";
import { cn } from "@/lib/utils";
import { Ellipsis } from "lucide-react";
import { useState, type ReactNode } from "react";

// How many groups are offered before "Plus".
const SHORT_LIST = 4;

type PoiFiltersProps = {
  selected: PoiGroup[];
  onChange: (groups: PoiGroup[]) => void;
  error: string | null;
  pois: Poi[];
  selectedSports: string[];
  onSportsChange: (sports: string[]) => void;
};

function Chip({
  pressed,
  onClick,
  children,
}: {
  pressed: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        "pointer-events-auto flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm font-semibold transition-colors duration-150 focus-visible:ring-3 focus-visible:ring-ring/50 motion-reduce:transition-none",
        pressed
          ? "border-foreground bg-foreground text-card"
          : "border-border bg-card text-foreground hover:bg-muted"
      )}
    >
      {children}
    </button>
  );
}

// Lies over the map: a single scrolling row on mobile, wrapped on desktop.
const ROW = "pointer-events-auto flex gap-2 overflow-x-auto px-3 md:pointer-events-none md:flex-wrap md:overflow-visible md:px-0";

export function PoiFilters({
  selected,
  onChange,
  error,
  pois,
  selectedSports,
  onSportsChange,
}: PoiFiltersProps) {
  const [showAll, setShowAll] = useState(false);
  const toggled = <T,>(list: T[], item: T) =>
    list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
  const sportChips = selected.includes("sport") ? sportsInZone(pois) : [];
  const groups = POI_GROUPS_ORDER.filter(
    (group, i) => showAll || i < SHORT_LIST || selected.includes(group)
  );

  return (
    <div role="group" aria-label="Lieux à afficher sur la carte" className="flex flex-col gap-2">
      <div className={ROW}>
        {groups.map((group) => {
          const Icon = POI_GROUP_ICONS[group];
          return (
            <Chip
              key={group}
              pressed={selected.includes(group)}
              onClick={() => onChange(toggled(selected, group))}
            >
              <Icon aria-hidden className="size-4" />
              {POI_GROUP_LABELS[group]}
            </Chip>
          );
        })}
        {!showAll && groups.length < POI_GROUPS_ORDER.length && (
          <button
            type="button"
            onClick={() => setShowAll(true)}
            className="pointer-events-auto flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-lg border border-border bg-card px-3 text-sm font-semibold hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <Ellipsis aria-hidden className="size-4" />
            Plus<span className="sr-only"> de types de lieux</span>
          </button>
        )}
      </div>
      {sportChips.length > 0 && (
        <div role="group" aria-label="Sports" className={ROW}>
          {sportChips.map((label) => (
            <Chip
              key={label}
              pressed={selectedSports.includes(label)}
              onClick={() => onSportsChange(toggled(selectedSports, label))}
            >
              {label}
            </Chip>
          ))}
        </div>
      )}
      {error && (
        <p
          role="alert"
          className="mx-3 w-fit rounded-lg bg-card px-3 py-2 text-sm text-destructive shadow-floating md:mx-0"
        >
          {error}
        </p>
      )}
    </div>
  );
}
