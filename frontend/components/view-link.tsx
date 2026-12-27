"use client";

import { cn } from "@/lib/utils";
import { go, goUp, viewHash, type View } from "@/lib/view";
import { ArrowLeft, X } from "lucide-react";
import type { ComponentProps, MouseEvent } from "react";

// Another tab or window is left to the browser.
function follow(event: MouseEvent, move: () => void) {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  move();
}

type ViewLinkProps = { to: View } & Omit<ComponentProps<"a">, "href" | "onClick">;

// `onFollow` is for what it closes, even when it leads to what is already on screen.
export function ViewLink({ to, onFollow, ...props }: ViewLinkProps & { onFollow?: () => void }) {
  return (
    <a
      href={viewHash(to)}
      onClick={(e) =>
        follow(e, () => {
          onFollow?.();
          go(to);
        })
      }
      {...props}
    />
  );
}

export const LINK_CLASS =
  "flex min-h-11 items-center gap-1.5 rounded-lg text-sm font-semibold text-primary hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none";

// `to` is the parent of what is on screen.
export function UpLink({ to, className, children, ...props }: ViewLinkProps) {
  return (
    <a
      href={viewHash(to)}
      onClick={(e) => follow(e, goUp)}
      className={cn(LINK_CLASS, "min-w-0", className)}
      {...props}
    >
      <ArrowLeft aria-hidden className="size-5 shrink-0" />
      <span className="truncate">{children}</span>
    </a>
  );
}

// The same, for what is open beside its parent.
export function CloseLink({ to, className, ...props }: ViewLinkProps) {
  return (
    <a
      href={viewHash(to)}
      onClick={(e) => follow(e, goUp)}
      className={cn(LINK_CLASS, "w-11 justify-center text-muted-foreground hover:text-foreground", className)}
      {...props}
    >
      <X aria-hidden className="size-5" />
    </a>
  );
}
