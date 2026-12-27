import { ViewLink } from "@/components/view-link";
import { cn } from "@/lib/utils";
import type { View } from "@/lib/view";
import { House, Map, UsersRound } from "lucide-react";

const SPACES = [
  { space: "map", label: "Carte", Icon: Map },
  { space: "homes", label: "Logements", Icon: House },
  { space: "project", label: "Notre projet", Icon: UsersRound },
] as const;

const isIn = (space: View["space"], shown: View["space"]) =>
  space === shown || (space === "homes" && shown === "test");

type SpaceNavProps = { shown: View["space"] };

// At the bottom of the screen of a phone, whatever is open. It goes on under what Android draws
// there, and is only moved when that comes and goes.
export function BottomNav({ shown }: SpaceNavProps) {
  return (
    <nav
      aria-label="Principal"
      className="absolute inset-x-0 bottom-[calc(var(--covered)-var(--covered-max))] z-20 flex h-[calc(--spacing(17)+var(--covered-max))] border-t border-border bg-card px-2 pt-1 pb-[calc(--spacing(1.5)+var(--covered-max))]"
    >
      {SPACES.map(({ space, label, Icon }) => {
        const isShown = isIn(space, shown);
        return (
          <ViewLink
            key={space}
            to={{ space }}
            aria-current={isShown ? "page" : undefined}
            className={cn(
              "flex flex-1 flex-col items-center justify-center gap-0.5 rounded-lg text-xs focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
              isShown ? "font-bold text-foreground" : "font-semibold text-muted-foreground"
            )}
          >
            <span
              className={cn(
                "flex h-7 w-14 items-center justify-center rounded-full",
                isShown && "bg-border"
              )}
            >
              <Icon aria-hidden className="size-5" />
            </span>
            {label}
          </ViewLink>
        );
      })}
    </nav>
  );
}

// On a computer, the map is always there.
export function Tabs({ shown }: SpaceNavProps) {
  return (
    <nav aria-label="Principal" className="flex shrink-0 gap-5 border-b border-border px-5">
      {SPACES.slice(1).map(({ space, label }) => {
        const isShown = isIn(space, shown);
        return (
          <ViewLink
            key={space}
            to={{ space }}
            aria-current={isShown ? "page" : undefined}
            className={cn(
              "flex min-h-11 items-center border-b-3 pt-1 text-sm font-bold focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
              isShown
                ? "border-foreground text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground"
            )}
          >
            {label}
          </ViewLink>
        );
      })}
    </nav>
  );
}
