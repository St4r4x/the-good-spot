import { useEffect, useEffectEvent, type RefObject } from "react";
import { attempt } from "./attempt";

// Less is not a move: a finger is never still.
const SLACK = 9;
// A little before Android opens its own menu.
const HOLD_TIME = 450;

export type Touch = {
  // The way a finger is followed. The other one is left to the browser, to scroll.
  axis: "x" | "y";
  // Whether to follow one that starts this way.
  follows?: (distance: number) => boolean;
  onMove: (distance: number) => void;
  // Zero when it was interrupted.
  onEnd: (distance: number) => void;
  // A long press, or a right click.
  onHold?: () => void;
};

export const isCalm = () =>
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

// Android only.
export const buzz = () => attempt(() => navigator.vibrate?.(14), false);

export function useTouch(ref: RefObject<HTMLElement | null>, touch: Touch): void {
  const follows = useEffectEvent((distance: number) => touch.follows?.(distance) ?? true);
  const handleMove = useEffectEvent(touch.onMove);
  const handleEnd = useEffectEvent(touch.onEnd);
  const handleHold = useEffectEvent(() => touch.onHold?.());
  const { axis } = touch;
  const canHold = touch.onHold !== undefined;

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    let start: { x: number; y: number } | null = null;
    let state: "still" | "followed" | "held" = "still";
    let distance = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const hold = () => {
      state = "held";
      buzz();
      handleHold();
    };
    const finish = (last: number) => {
      clearTimeout(timer);
      if (state === "followed") handleEnd(last);
      start = null;
      state = "still";
    };
    const listeners = {
      touchstart({ touches, target }: TouchEvent) {
        finish(0);
        if (touches.length > 1 || (target as Element).closest("input, select, textarea")) return;
        start = { x: touches[0].clientX, y: touches[0].clientY };
        distance = 0;
        if (canHold) timer = setTimeout(hold, HOLD_TIME);
      },
      touchmove(event: TouchEvent) {
        if (!start) return;
        const x = event.touches[0].clientX - start.x;
        const y = event.touches[0].clientY - start.y;
        if (state === "still") {
          if (Math.hypot(x, y) < SLACK) return;
          clearTimeout(timer);
          const [along, across] = axis === "x" ? [x, y] : [y, x];
          if (!event.cancelable || Math.abs(along) <= Math.abs(across) || !follows(along)) {
            start = null;
            return;
          }
          state = "followed";
        }
        event.preventDefault();
        if (state === "held") return;
        distance = axis === "x" ? x : y;
        handleMove(distance);
      },
      touchend(event: TouchEvent) {
        // Otherwise it is also a tap on what is there.
        if (state !== "still") event.preventDefault();
        finish(distance);
      },
      touchcancel: () => finish(0),
      contextmenu(event: MouseEvent) {
        if (!canHold) return;
        event.preventDefault();
        if (state !== "still") return;
        clearTimeout(timer);
        if (start) hold();
        else handleHold();
      },
    };
    const entries = Object.entries(listeners) as [string, EventListener][];
    // Not passive: that is how a scroll is taken from the browser.
    for (const [name, listener] of entries) element.addEventListener(name, listener, { passive: false });
    return () => {
      clearTimeout(timer);
      for (const [name, listener] of entries) element.removeEventListener(name, listener);
    };
  }, [ref, axis, canHold]);
}
