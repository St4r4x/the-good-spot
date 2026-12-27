"use client";

import { Input } from "@/components/ui/input";
import { hasPostcode, suggestAddresses, type Suggestion } from "@/lib/suggestions";
import { useCombobox } from "@/lib/use-combobox";
import { cn } from "@/lib/utils";
import { Check, MapPin } from "lucide-react";
import { useEffect, useRef, type ComponentProps } from "react";

const NOTHING: Suggestion[] = [];
const ask = (query: string, signal: AbortSignal) => suggestAddresses(query, signal).catch(() => NOTHING);

type AddressInputProps = {
  id: string;
  value: string;
  // Null when it is typed, not chosen in the list.
  onChange: (value: string, chosen: Suggestion | null) => void;
  isChosen: boolean;
} & Pick<ComponentProps<"input">, "placeholder" | "required" | "aria-invalid" | "aria-describedby">;

// The list is a help: any address can be typed, whether it is there or not.
export function AddressInput({ id, value, onChange, isChosen, ...props }: AddressInputProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const box = useCombobox({ id, ask, onChoose: (chosen) => onChange(chosen.text, chosen) });
  const found = box.found ?? NOTHING;
  const isListed = box.isOpen && !isChosen && found.length > 0;

  // On a phone, the keyboard covers what is under the field.
  useEffect(() => {
    if (isListed) boxRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [isListed, found]);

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
        <ul {...box.listProps} aria-label="Adresses proposées">
          {found.map((suggestion, i) => (
            <li
              key={`${suggestion.text} ${i}`}
              {...box.optionProps(i)}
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
