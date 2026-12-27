"use client";

import { Input } from "@/components/ui/input";
import { hasPostcode, MIN_LETTERS, suggestAddresses, type Suggestion } from "@/lib/suggestions";
import { useCombobox } from "@/lib/use-combobox";
import { cn } from "@/lib/utils";
import { Check, MapPin } from "lucide-react";
import { useEffect, useRef, type ComponentProps } from "react";

const NOTHING: Suggestion[] = [];
const askAddresses = (query: string, signal: AbortSignal) =>
  suggestAddresses(query, signal).catch(() => NOTHING);

type AddressInputProps = {
  id: string;
  value: string;
  // Null when it is typed, not chosen in the list.
  onChange: (value: string, chosen: Suggestion | null) => void;
  isChosen: boolean;
  // What is offered, instead of addresses. Never fails.
  ask?: (query: string, signal: AbortSignal) => Promise<Suggestion[]>;
  // What to say when there is nothing to offer.
  nothing?: string;
  // Whether Enter takes the first one when none was pointed at.
  takesFirst?: boolean;
} & Pick<ComponentProps<"input">, "autoFocus" | "placeholder" | "required" | "aria-invalid" | "aria-describedby">;

// The list is a help: any address can be typed, whether it is there or not.
export function AddressInput({
  id,
  value,
  onChange,
  isChosen,
  ask = askAddresses,
  nothing,
  takesFirst,
  ...props
}: AddressInputProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const box = useCombobox({ id, ask, takesFirst, onChoose: (chosen) => onChange(chosen.text, chosen) });
  const found = box.found ?? NOTHING;
  const isListed = box.isOpen && !isChosen && found.length > 0;
  const isTold =
    nothing !== undefined && box.isOpen && !isChosen && !isListed && value.trim().length >= MIN_LETTERS;
  const isShown = isListed || isTold;

  // On a phone, the keyboard covers what is under the field.
  useEffect(() => {
    if (isShown) boxRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [isShown, found]);

  return (
    <div
      ref={boxRef}
      className={cn(
        // With the height of QuestionActions, which would be over the list.
        "relative scroll-mt-3 scroll-mb-22 rounded-lg",
        isShown && "border border-ring bg-card ring-3 ring-ring/50"
      )}
    >
      <Input
        {...props}
        {...box.inputProps(isListed)}
        value={value}
        onChange={(e) => {
          onChange(e.target.value, null);
          box.type(e.target.value);
        }}
        onFocus={() => {
          box.open();
          if (!found.length && !hasPostcode(value)) box.searchNow(value);
        }}
        className={cn(
          isChosen && "pr-11",
          isShown &&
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
      {isTold && (
        <p role="status" className="border-t border-border px-3 py-3 text-[15px]">
          {box.isSearching ? "Recherche…" : nothing}
        </p>
      )}
      {isListed && (
        <ul {...box.listProps} aria-label="Adresses proposées">
          {found.map(({ name, detail, text, Icon = MapPin }, i) => (
            <li
              key={`${text} ${i}`}
              {...box.optionProps(i)}
              className="flex min-h-13 cursor-pointer items-center gap-2.5 border-t border-border px-3 py-1.5 last:rounded-b-lg hover:bg-muted aria-selected:bg-muted"
            >
              <Icon aria-hidden className="size-4.5 shrink-0 text-muted-foreground" />
              <span className="min-w-0">
                <span className="block text-[15px] leading-snug font-semibold">{name}</span>
                <span className="block text-sm leading-snug text-muted-foreground">{detail}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
