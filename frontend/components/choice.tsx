import { cn } from "@/lib/utils";
import { useId } from "react";

type ChoiceProps = {
  // The question, and what helps to answer it.
  title: string;
  isTitleHidden?: boolean;
  help?: string;
  // Before the options, when a wrong answer is likely without it.
  isHelpFirst?: boolean;
  options: { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
  // How many options side by side. One is for sentences.
  columns?: 1 | 2 | 4;
};

const COLUMNS = { 1: "", 2: "grid-cols-2", 4: "grid-cols-4" };

// One of a few options, all in sight.
export function Choice({
  title,
  isTitleHidden,
  help,
  isHelpFirst,
  options,
  value,
  onChange,
  columns = 2,
}: ChoiceProps) {
  const id = useId();
  const isList = columns === 1;
  const helpText = help && (
    <p id={`${id}-help`} className={cn("text-xs text-muted-foreground", isHelpFirst ? "pb-1" : "pt-1.5")}>
      {help}
    </p>
  );
  // The labels are positioned, so that a hidden button stays in its own: focusing one further
  // away would scroll the page.
  return (
    <fieldset className="min-w-0" aria-describedby={help && `${id}-help`}>
      <legend className={cn(isTitleHidden ? "sr-only" : "pb-2 text-sm font-semibold")}>{title}</legend>
      {isHelpFirst && helpText}
      <div className={cn("grid", COLUMNS[columns], !isList && "gap-1 rounded-lg bg-muted p-1")}>
        {options.map((option) => (
          <label
            key={option.value}
            className={cn(
              "relative flex min-h-11 cursor-pointer items-center gap-2.5 text-sm md:min-h-9",
              !isList && [
                "justify-center rounded-md px-1.5 text-center font-semibold text-muted-foreground transition-colors duration-150 motion-reduce:transition-none",
                "has-checked:bg-card has-checked:text-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
              ]
            )}
          >
            <input
              type="radio"
              name={id}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
              className={isList ? "size-4 shrink-0 cursor-pointer accent-primary" : "sr-only"}
            />
            {option.label}
          </label>
        ))}
      </div>
      {!isHelpFirst && helpText}
    </fieldset>
  );
}
