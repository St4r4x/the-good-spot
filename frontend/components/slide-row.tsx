"use client";

import { attempt } from "@/lib/attempt";
import { buzz, isCalm, useTouch } from "@/lib/use-touch";
import { cn } from "@/lib/utils";
import type { LucideIcon } from "lucide-react";
import { useRef, useState, type ReactNode, type Ref } from "react";
import { flushSync } from "react-dom";

// Where letting go does something.
const FAR = 100;
// How much of the way is followed where there is nothing.
const RESISTANCE = 0.18;
// As long as the transition below.
const SLIDE_TIME = 240;

const SHOWN_KEY = "slides-shown";
export const wereSlidesShown = () => attempt(() => localStorage.getItem(SHOWN_KEY) !== null, true);

export type Slide = { label: string; Icon: LucideIcon; onSlide: () => void };

type SideProps = { slide: Slide | null; to: "right" | "left" };

function Side({ slide, to }: SideProps) {
  return (
    <div
      className={cn(
        "absolute inset-y-0 flex w-1/2 items-center bg-muted transition-colors duration-150 motion-reduce:transition-none",
        to === "right"
          ? "left-0 group-data-far/row:bg-primary group-data-far/row:text-primary-foreground group-data-[slide=left]/row:hidden group-data-[slide=right]/row:w-full"
          : "right-0 justify-end group-data-far/row:bg-foreground group-data-far/row:text-card group-data-[slide=left]/row:w-full group-data-[slide=right]/row:hidden"
      )}
    >
      {slide && (
        <span className="flex w-25 flex-col items-center gap-1 text-center text-[13px] leading-tight font-semibold">
          <slide.Icon className="size-5.5" />
          {slide.label}
        </span>
      )}
    </div>
  );
}

type SlideRowProps = {
  // What there is to do on each side, if anything.
  right: Slide | null;
  left: Slide | null;
  // A long press, or a right click.
  onHold: () => void;
  // Moves by itself, once, to show both sides.
  isShowing: boolean;
  onShown: () => void;
  ref?: Ref<HTMLLIElement>;
  className?: string;
  children: ReactNode;
};

// A row of a list that a finger can slide. Its colour changes where letting go does something.
export function SlideRow({
  right,
  left,
  onHold,
  isShowing,
  onShown,
  ref,
  className,
  children,
}: SlideRowProps) {
  const frontRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [isSliding, setIsSliding] = useState(false);

  // Drawn without React, which would be too slow to follow a finger.
  function place(distance: number, isFollowed: boolean) {
    const front = frontRef.current!;
    const row = front.parentElement!;
    front.style.transition = isFollowed ? "none" : "";
    front.style.transform = distance ? `translateX(${distance}px)` : "";
    if (distance) row.dataset.slide = distance > 0 ? "right" : "left";
    return row;
  }
  const slideAt = (distance: number) => (distance > 0 ? right : left);
  const isFar = (distance: number) => slideAt(distance) !== null && Math.abs(distance) > FAR;

  function markShown() {
    attempt(() => localStorage.setItem(SHOWN_KEY, "1"), undefined);
    onShown();
  }

  useTouch(frontRef, {
    axis: "x",
    onMove(distance) {
      clearTimeout(timerRef.current);
      if (isShowing) markShown();
      setIsSliding(true);
      const row = place(slideAt(distance) ? distance : distance * RESISTANCE, true);
      if (isFar(distance) && !("far" in row.dataset)) buzz();
      row.toggleAttribute("data-far", isFar(distance));
    },
    onEnd(distance) {
      const slide = isFar(distance) ? slideAt(distance) : null;
      // A rejected one leaves by its side, to come back further down.
      const isLeaving = slide !== null && slide === left;
      const row = place(isLeaving ? -frontRef.current!.offsetWidth : 0, false);
      timerRef.current = setTimeout(
        () => {
          if (slide) flushSync(slide.onSlide);
          if (isLeaving) place(0, true);
          setIsSliding(false);
          delete row.dataset.slide;
          delete row.dataset.far;
        },
        isCalm() ? 0 : SLIDE_TIME
      );
    },
    onHold,
  });

  return (
    <li
      ref={ref}
      data-showing={isShowing || undefined}
      className="group/row relative overflow-clip border-t border-border"
    >
      {(isSliding || isShowing) && (
        <div aria-hidden>
          <Side slide={right} to="right" />
          <Side slide={left} to="left" />
        </div>
      )}
      <div
        ref={frontRef}
        data-front
        onAnimationEnd={isShowing ? markShown : undefined}
        className={cn(
          "relative touch-pan-y touch-pinch-zoom bg-card transition-[transform,scale,background-color] duration-240 [-webkit-touch-callout:none] motion-reduce:transition-none pointer-coarse:select-none pointer-coarse:active:scale-[0.985] pointer-coarse:active:delay-90",
          isShowing && "animate-[show-slides_2.6s_ease-in-out_700ms]",
          className
        )}
      >
        {children}
      </div>
    </li>
  );
}
