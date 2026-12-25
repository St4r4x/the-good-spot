import type { Person } from "@/lib/people";
import { cn } from "@/lib/utils";

// Decorative: always next to the person's name or trip in full text.
export function PersonBadge({
  person,
  index,
  className,
}: {
  person: Pick<Person, "initial">;
  index: 0 | 1;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-6 shrink-0 items-center justify-center rounded-full text-xs leading-none font-bold text-foreground",
        index === 0 ? "bg-person1" : "bg-person2",
        className
      )}
    >
      {person.initial}
    </span>
  );
}
