"use client";

import { Chip, PoiTypes, TypeChip, type ChosenTypes } from "@/components/poi-types";
import type { Poi } from "@/lib/api";
import { sportsInZone, visibleGroups } from "@/lib/pois";
import { SlidersHorizontal, X } from "lucide-react";
import { useId, useRef, useState } from "react";

type PoiFiltersProps = ChosenTypes & {
  error: string | null;
  pois: Poi[];
  selectedSports: string[];
  onSportsChange: (sports: string[]) => void;
};

// Lies over the map, on one line: it scrolls on mobile. On desktop those that do not fit
// are left to the full list, and come into view if they are given the focus.
// `relative` keeps the visually hidden text of its chips inside, instead of
// widening the page.
const ROW =
  "pointer-events-auto relative flex gap-2 overflow-x-auto px-3 py-1 md:pointer-events-none md:max-h-13 md:flex-wrap md:gap-y-4 md:overflow-hidden md:px-1 md:-mx-1";
const ON_MAP = "pointer-events-auto";

export function PoiFilters({
  selected,
  onChange,
  error,
  pois,
  selectedSports,
  onSportsChange,
}: PoiFiltersProps) {
  const listId = useId();
  const openerRef = useRef<HTMLButtonElement>(null);
  const [isListOpen, setIsListOpen] = useState(false);
  // A phone only shows a few of them.
  const [first] = useState(selected);
  const sports = selected.includes("sport") ? sportsInZone(pois) : [];

  function closeList() {
    setIsListOpen(false);
    openerRef.current?.focus();
  }

  return (
    <div
      role="group"
      aria-label="Lieux à afficher sur la carte"
      onKeyDown={(e) => {
        if (isListOpen && e.key === "Escape") closeList();
      }}
      className="relative flex flex-col gap-2"
    >
      <div className={ROW}>
        {/* First, or it would be out of sight on a phone. */}
        <Chip
          ref={openerRef}
          aria-expanded={isListOpen}
          aria-controls={listId}
          onClick={() => setIsListOpen(!isListOpen)}
          className={ON_MAP}
        >
          <SlidersHorizontal aria-hidden className="size-4" />
          Lieux<span className="sr-only"> : choisir les types</span>
        </Chip>
        {visibleGroups(selected, first).map((group) => (
          <TypeChip
            key={group}
            group={group}
            selected={selected}
            onChange={onChange}
            className={ON_MAP}
          />
        ))}
      </div>
      {isListOpen && (
        // Over the rest, so that the map does not move.
        <div
          id={listId}
          className="pointer-events-auto absolute inset-x-3 top-13 z-10 flex max-h-[55dvh] flex-col gap-4 overflow-y-auto rounded-xl bg-card p-4 shadow-floating md:right-auto md:left-0 md:max-h-[70dvh] md:w-[440px]"
        >
          <div className="flex items-start gap-2">
            <p className="flex-1 text-sm text-muted-foreground">
              Les types de lieux choisis ici s&apos;affichent sur la carte, et chaque logement testé
              donne la distance au plus proche.
            </p>
            <button
              type="button"
              onClick={closeList}
              aria-label="Fermer la liste des lieux"
              className="-mt-2 -mr-2 flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors duration-150 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 motion-reduce:transition-none"
            >
              <X aria-hidden className="size-5" />
            </button>
          </div>
          <PoiTypes selected={selected} onChange={onChange} />
        </div>
      )}
      {sports.length > 0 && (
        <div role="group" aria-label="Sports" className={ROW}>
          {sports.map((label) => {
            const isSelected = selectedSports.includes(label);
            return (
              <Chip
                key={label}
                aria-pressed={isSelected}
                onClick={() =>
                  onSportsChange(
                    isSelected ? selectedSports.filter((s) => s !== label) : [...selectedSports, label]
                  )
                }
                className={ON_MAP}
              >
                {label}
              </Chip>
            );
          })}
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
