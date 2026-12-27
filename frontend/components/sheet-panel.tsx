"use client";

import { buzz, isCalm, useTouch } from "@/lib/use-touch";
import { cn } from "@/lib/utils";
import { leaveSheet } from "@/lib/view";
import { useRef, type ReactNode } from "react";

// How far down it is pulled to be closed.
const FAR = 90;
const LEAVE_TIME = 200;

type SheetPanelProps = {
  // On a phone, where it covers what it was opened from.
  isPullable: boolean;
  // Comes from the card of the map.
  isRising: boolean;
  onRisen: () => void;
  // Whether what is behind has to show, until this sheet is gone.
  onPull: (isPulled: boolean) => void;
  isDocked: boolean;
  className?: string;
  children: ReactNode;
};

export function SheetPanel({
  isPullable,
  isRising,
  onRisen,
  onPull,
  isDocked,
  className,
  children,
}: SheetPanelProps) {
  const ref = useRef<HTMLElement>(null);
  const isPulledRef = useRef(false);

  // Drawn without React, which would be too slow to follow a finger.
  function place(to: string, isFollowed: boolean) {
    ref.current!.style.transition = isFollowed ? "none" : "";
    ref.current!.style.transform = to;
  }
  useTouch(ref, {
    axis: "y",
    // Otherwise it scrolls.
    follows: (distance) => isPullable && distance > 0 && ref.current!.scrollTop <= 0,
    onMove(distance) {
      if (!isPulledRef.current) onPull(true);
      isPulledRef.current = true;
      place(`translateY(${Math.max(distance, 0)}px)`, true);
    },
    onEnd(distance) {
      isPulledRef.current = false;
      const isLeaving = distance > FAR;
      place(isLeaving ? "translateY(100%)" : "", false);
      if (isLeaving) buzz();
      setTimeout(
        () => {
          if (isLeaving) leaveSheet();
          else onPull(false);
        },
        isCalm() ? 0 : LEAVE_TIME
      );
    },
  });

  return (
    <section
      ref={ref}
      aria-label="Fiche du logement"
      data-map-panel={isDocked || undefined}
      onAnimationEnd={(e) => e.target === ref.current && onRisen()}
      className={cn(
        "transition-transform duration-200 motion-reduce:transition-none",
        isRising && "animate-[rise_280ms_cubic-bezier(0.32,0.72,0,1)]",
        className
      )}
    >
      {isPullable && <div aria-hidden className="mx-auto mt-2 -mb-1 h-1 w-9 rounded-full bg-input/60" />}
      {children}
    </section>
  );
}
