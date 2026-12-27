import { cn } from "@/lib/utils";
import { useId } from "react";

type ChoiceProps = {
  // Only said to those who do not see the options.
  title: string;
  options: { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
};

// One of two or three options, side by side.
export function Choice({ title, options, value, onChange }: ChoiceProps) {
  const id = useId();
  // The labels are positioned, so that a hidden button stays in its own: focusing one further
  // away would scroll the page.
  return (
    <fieldset className="min-w-0">
      <legend className="sr-only">{title}</legend>
      <div className="grid auto-cols-fr grid-flow-col gap-1 rounded-lg bg-foreground/7 p-1">
        {options.map((option) => (
          <label
            key={option.value}
            className={cn(
              "relative flex min-h-11 cursor-pointer items-center justify-center gap-2.5 rounded-md px-1.5 text-center text-sm font-semibold text-muted-foreground transition-colors duration-150 motion-reduce:transition-none md:min-h-9",
              "has-checked:bg-card has-checked:text-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
            )}
          >
            <input
              type="radio"
              name={id}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
