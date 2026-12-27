"use client";

import { Input } from "@/components/ui/input";
import { MIN_LETTERS, searchPlaces, stationsOf, wholeTown, type Found } from "@/lib/place-search";
import { inTown, type TownArea } from "@/lib/town";
import type { Transit } from "@/lib/transit";
import { useCombobox } from "@/lib/use-combobox";
import { useMedia } from "@/lib/use-media";
import {
  Building2,
  GraduationCap,
  House,
  MapPin,
  Search,
  Signpost,
  TrainFront,
  X,
  type LucideIcon,
} from "lucide-react";
import { useRef, useState } from "react";

const ICONS: Record<Found["kind"], LucideIcon> = {
  exact: House,
  street: Signpost,
  station: TrainFront,
  school: GraduationCap,
  place: MapPin,
  town: Building2,
};
// Enough to know what can be typed.
const FIRST_STATIONS = 8;

type PlaceSearchProps = {
  id: string;
  value: string;
  onChange: (value: string) => void;
  onChoose: (found: Found) => void;
  // Where to look first. Null for anywhere.
  area: TownArea | null;
  // Null until it is loaded.
  transit: Transit | null;
  // To go back to the town alone, once something more precise was chosen.
  offersTown: boolean;
};

// A street, a station or a school: whatever the listing says.
export function PlaceSearch({ id, value, onChange, onChoose, area, transit, offersTown }: PlaceSearchProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [hasFailed, setHasFailed] = useState(false);
  const isTouch = useMedia("(pointer: coarse)");

  async function ask(query: string): Promise<Found[]> {
    if (!query.trim()) {
      const stations = area && transit ? stationsOf(area, transit).slice(0, FIRST_STATIONS) : [];
      return area && offersTown ? [wholeTown(area.town), ...stations] : stations;
    }
    try {
      const found = await searchPlaces(query, area, transit);
      setHasFailed(false);
      return found;
    } catch {
      setHasFailed(true);
      return [];
    }
  }

  const box = useCombobox({
    id,
    ask,
    takesFirst: true,
    onChoose(found) {
      // The keyboard would cover the map.
      if (isTouch) inputRef.current?.blur();
      onChoose(found);
    },
  });
  const isEmpty = !value.trim();
  const isTooShort = value.trim().length < MIN_LETTERS;
  const count = box.found?.length ?? 0;
  const nothing = hasFailed
    ? "La recherche ne répond pas. Placez la carte sous l'épingle."
    : `Rien de ce nom${area ? ` ${inTown(area.town.name)} ni ailleurs` : ""}. Essayez un autre mot, ou placez la carte.`;
  const isShown = box.isOpen && box.found !== null && (count > 0 || !isTooShort);

  return (
    <div className="relative">
      <Search
        aria-hidden
        className="pointer-events-none absolute top-3.5 left-3 size-5 text-muted-foreground"
      />
      <Input
        ref={inputRef}
        {...box.inputProps(isShown && count > 0)}
        aria-label="Rue, métro ou école"
        placeholder="Rue, métro, école…"
        enterKeyHint="search"
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          box.type(e.target.value);
        }}
        onFocus={() => {
          box.open();
          box.searchNow(value);
        }}
        className="h-12 px-10.5"
      />
      {!isEmpty && (
        <button
          type="button"
          aria-label="Effacer"
          // The field keeps the focus.
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            onChange("");
            inputRef.current!.focus();
            box.open();
            box.searchNow("");
          }}
          className="absolute top-0.5 right-0.5 flex size-11 cursor-pointer items-center justify-center rounded-lg text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <X aria-hidden className="size-5" />
        </button>
      )}
      {isShown && (
        // It has to stay above the keyboard of a phone.
        <div className="absolute inset-x-0 top-full z-10 mt-1 max-h-[max(10rem,calc(55dvh-12rem))] overflow-y-auto overscroll-contain rounded-lg border border-border bg-card shadow-floating md:max-h-96">
          {isEmpty && <p className="px-3.5 pt-3 pb-1.5 text-sm text-muted-foreground">Souvent cité dans une annonce</p>}
          {count === 0 && (
            <p role="status" className="px-3.5 py-3 text-[15px]">
              {nothing}
            </p>
          )}
          {count > 0 && (
            <ul {...box.listProps} aria-label="Lieux proposés">
              {box.found!.map((found, i) => {
                const Icon = ICONS[found.kind];
                return (
                  <li
                    key={i}
                    {...box.optionProps(i)}
                    className="flex min-h-13 cursor-pointer items-center gap-3 border-t border-border px-3.5 py-1.5 first:border-t-0 hover:bg-muted aria-selected:bg-muted"
                  >
                    <Icon aria-hidden className="size-5 shrink-0 text-muted-foreground" />
                    <span className="min-w-0">
                      <span className="block text-[15px] leading-snug font-semibold">{found.name}</span>
                      <span className="block text-sm leading-snug text-muted-foreground">{found.detail}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
