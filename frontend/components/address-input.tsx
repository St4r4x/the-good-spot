"use client";

import { Input } from "@/components/ui/input";
import { hasPostcode, suggestAddresses, type Suggestion } from "@/lib/suggestions";
import { cn } from "@/lib/utils";
import { Check, MapPin } from "lucide-react";
import { useEffect, useRef, useState, type ComponentProps, type KeyboardEvent } from "react";

// Between two letters of someone who types.
const PAUSE_MS = 200;
const NOTHING: Suggestion[] = [];

type AddressInputProps = {
  id: string;
  value: string;
  // Null when it is typed, not chosen in the list.
  onChange: (value: string, chosen: Suggestion | null) => void;
  isChosen: boolean;
} & Pick<ComponentProps<"input">, "placeholder" | "required" | "aria-invalid" | "aria-describedby">;

// The list is a help: any address can be typed, whether it is there or not.
export function AddressInput({ id, value, onChange, isChosen, ...props }: AddressInputProps) {
  const [found, setFound] = useState(NOTHING);
  const [isOpen, setIsOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const boxRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<{ timer: number; controller: AbortController } | null>(null);
  const isListed = isOpen && !isChosen && found.length > 0;
  const listId = `${id}-list`;
  const optionId = (i: number) => `${id}-option-${i}`;

  function stopSearch() {
    if (!searchRef.current) return;
    window.clearTimeout(searchRef.current.timer);
    searchRef.current.controller.abort();
    searchRef.current = null;
  }
  useEffect(() => stopSearch, []);

  function search(query: string, delay: number) {
    stopSearch();
    const controller = new AbortController();
    const ask = async () => {
      const suggestions = await suggestAddresses(query, controller.signal).catch(() => NOTHING);
      if (controller.signal.aborted) return;
      setFound(suggestions);
      setActive(-1);
    };
    searchRef.current = { timer: window.setTimeout(ask, delay), controller };
  }

  // On a phone, the keyboard covers what is under the field.
  useEffect(() => {
    if (isListed) boxRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [isListed, found]);

  function choose(suggestion: Suggestion) {
    stopSearch();
    setIsOpen(false);
    setFound(NOTHING);
    setActive(-1);
    onChange(suggestion.text, suggestion);
  }

  function handleKeyDown(e: KeyboardEvent) {
    if (!isListed) return;
    if (e.key === "Escape") setIsOpen(false);
    else if (e.key === "ArrowDown") setActive((active + 1) % found.length);
    else if (e.key === "ArrowUp") setActive((active <= 0 ? found.length : active) - 1);
    else if (e.key === "Enter" && active >= 0) choose(found[active]);
    else return;
    e.preventDefault();
  }

  return (
    <div
      ref={boxRef}
      className={cn(
        // With the height of QuestionActions, which would be over the list.
        "relative scroll-mt-3 scroll-mb-22 rounded-lg",
        isListed && "border border-ring bg-card ring-3 ring-ring/50"
      )}
    >
      <Input
        {...props}
        id={id}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={isListed}
        aria-controls={isListed ? listId : undefined}
        aria-activedescendant={isListed && active >= 0 ? optionId(active) : undefined}
        value={value}
        onChange={(e) => {
          onChange(e.target.value, null);
          setIsOpen(true);
          search(e.target.value, PAUSE_MS);
        }}
        onFocus={() => {
          setIsOpen(true);
          if (!found.length && !hasPostcode(value)) search(value, 0);
        }}
        onBlur={() => setIsOpen(false)}
        onKeyDown={handleKeyDown}
        // The one of the browser would cover the list.
        autoComplete="off"
        className={cn(
          isChosen && "pr-11",
          isListed &&
            "border-transparent focus-visible:border-transparent focus-visible:ring-0 aria-invalid:border-transparent aria-invalid:ring-0"
        )}
      />
      {isChosen && (
        <Check
          role="img"
          aria-label="Adresse trouvée"
          className="pointer-events-none absolute top-3 right-3 size-5 text-primary"
        />
      )}
      {isListed && (
        <ul id={listId} role="listbox" aria-label="Adresses proposées">
          {found.map((suggestion, i) => (
            <li
              key={`${suggestion.text} ${i}`}
              id={optionId(i)}
              role="option"
              aria-selected={i === active}
              // The field keeps the focus: losing it closes the list.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choose(suggestion)}
              className="flex min-h-13 cursor-pointer items-center gap-2.5 border-t border-border px-3 py-1.5 last:rounded-b-lg hover:bg-muted aria-selected:bg-muted"
            >
              <MapPin aria-hidden className="size-4.5 shrink-0 text-muted-foreground" />
              <span className="min-w-0">
                <span className="block text-[15px] leading-snug font-semibold">{suggestion.name}</span>
                <span className="block text-sm leading-snug text-muted-foreground">{suggestion.town}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
