import { PageTitle } from "@/components/sub-page";
import { cn } from "@/lib/utils";
import type { ComponentProps, ReactNode } from "react";

// One question at a time: what those about the aids and the first ones have in common.

type QuestionProgressProps = { position: number; count: number };

// `position` starts at 0.
export function QuestionProgress({ position, count }: QuestionProgressProps) {
  return (
    <div className="flex items-center gap-3">
      <p className="shrink-0 text-sm text-muted-foreground tabular-nums">
        Question {position + 1} sur {count}
      </p>
      <div aria-hidden className="flex flex-1 gap-1.5">
        {Array.from({ length: count }, (_, i) => (
          <span
            key={i}
            className={cn("h-1 flex-1 rounded-full", i <= position ? "bg-foreground" : "bg-border")}
          />
        ))}
      </div>
    </div>
  );
}

export function QuestionTitle({ className, ...props }: ComponentProps<typeof PageTitle>) {
  return <PageTitle className={cn("text-[28px] leading-tight md:text-2xl", className)} {...props} />;
}

// Nothing is chosen beforehand.
export type Option = { value: string; label: string; hint?: string };

type OptionsProps = {
  name: string;
  options: Option[];
  // Short enough to be side by side.
  isGrid?: boolean;
  value: string;
  onChange: (value: string) => void;
  labelledBy: string;
  describedBy?: string;
};

export function Options({
  name,
  options,
  isGrid,
  value,
  onChange,
  labelledBy,
  describedBy,
}: OptionsProps) {
  return (
    <div
      role="radiogroup"
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      className={cn("grid gap-2.5", isGrid && "grid-cols-4")}
    >
      {options.map((option) => (
        <label
          key={option.value}
          // Positioned, so that focusing a hidden button does not scroll the page.
          className={cn(
            "relative flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border-2 border-border px-4 font-semibold transition-colors duration-150 motion-reduce:transition-none",
            "hover:bg-muted has-checked:border-foreground has-checked:bg-muted has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
            isGrid && "justify-center px-1 text-center",
            option.hint && "py-3"
          )}
        >
          <input
            type="radio"
            name={name}
            value={option.value}
            checked={value === option.value}
            onChange={() => onChange(option.value)}
            className={isGrid ? "sr-only" : "size-5 shrink-0 cursor-pointer accent-foreground outline-none"}
          />
          <span>
            {option.label}
            {option.hint && (
              <span className="block text-[15px] font-normal text-muted-foreground">{option.hint}</span>
            )}
          </span>
        </label>
      ))}
    </div>
  );
}

// The way on stays in sight, whatever the height of the question.
export function QuestionActions({ children }: { children: ReactNode }) {
  return <div className="sticky bottom-0 mt-auto flex gap-3 bg-card pt-3 pb-4">{children}</div>;
}
