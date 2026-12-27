import { PersonBadge } from "@/components/person-badge";
import type { Person } from "@/lib/people";
import { asset } from "@/lib/site";
import { cn } from "@/lib/utils";
import { House } from "lucide-react";
import Image from "next/image";

export const EXAMPLE_PEOPLE: [Person, Person] = [
  { label: "Léa", inSentence: "Léa", initial: "L" },
  { label: "Karim", inSentence: "Karim", initial: "K" },
];

// Where things are in paris-example.webp, a drawing of what the map shows.
const CENTRE = { x: 47.76, y: 50.52 };
const WORKPLACES = [
  { left: "49.91%", top: "43.34%" },
  { left: "41.93%", top: "60.68%" },
] as const;
// On a phone, the names take the place of the other one.
const HOME = "top-[49.5%] left-[44.2%] md:top-[62.49%] md:left-[49.78%]";

type ParisExampleProps = {
  // Position the middle of the zones with left/top, and set a width.
  className: string;
  preload?: boolean;
};

export function ParisExample({ className, preload }: ParisExampleProps) {
  return (
    <div
      role="img"
      aria-label="Exemple sur une carte de Paris : la zone de Léa en bleu, celle de Karim en jaune, et en vert la zone commune où se trouve un logement"
      className={cn("absolute aspect-[2600/1700]", className)}
      style={{ transform: `translate(-${CENTRE.x}%, -${CENTRE.y}%)` }}
    >
      <Image
        src={asset("/paris-example.webp")}
        alt=""
        width={2600}
        height={1700}
        sizes="(min-width: 768px) 1600px, 1000px"
        preload={preload}
        className="size-full max-w-none"
      />
      {WORKPLACES.map((position, i) => (
        <span
          key={position.left}
          aria-hidden
          style={position}
          className="absolute flex -translate-x-4 -translate-y-1/2 items-center gap-1.5 rounded-full border-2 border-foreground bg-card py-0.5 pr-3 pl-0.5 text-sm font-semibold"
        >
          <PersonBadge person={EXAMPLE_PEOPLE[i]} index={i as 0 | 1} />
          {EXAMPLE_PEOPLE[i].label}
        </span>
      ))}
      <span
        aria-hidden
        className={cn(
          HOME,
          "absolute flex size-10 -translate-1/2 items-center justify-center rounded-lg border-2 border-card bg-primary text-primary-foreground"
        )}
      >
        <House className="size-5" />
      </span>
    </div>
  );
}
