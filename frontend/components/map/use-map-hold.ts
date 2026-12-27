import type { Point } from "@/components/pointed-place";
import { buzz } from "@/lib/use-touch";
import type L from "leaflet";
import { useEffect, useEffectEvent, type RefObject } from "react";

// Longer than a tap.
const RING_DELAY = 120;
const HOLD_TIME = 500;
// Less is not a move.
const SLACK = 9;

// A finger that stays on the map, with a ring that grows under it: not every phone tells it.
export function useMapHold(mapRef: RefObject<L.Map | null>, onHold: (point: Point) => void) {
  const handleHold = useEffectEvent(onHold);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const container = map.getContainer();
    const ring = document.createElement("span");
    ring.className = "hold-ring";
    let start: PointerEvent | null = null;
    let timers: ReturnType<typeof setTimeout>[] = [];
    // What comes when it is lifted is not another touch, for the map nor for what is under it.
    let isHeld = false;

    const stop = () => {
      timers.forEach(clearTimeout);
      timers = [];
      ring.remove();
      start = null;
    };
    const ignore = (event: Event) => {
      event.stopImmediatePropagation();
      event.preventDefault();
    };
    const listeners = {
      pointerdown(event: PointerEvent) {
        stop();
        isHeld = false;
        const { pointerType, isPrimary, clientX, clientY, target } = event;
        const isTaken = (target as Element).closest(".leaflet-marker-icon, .leaflet-popup, .leaflet-control");
        if (pointerType !== "touch" || !isPrimary || isTaken) return;
        start = event;
        const { left, top } = container.getBoundingClientRect();
        ring.style.left = `${clientX - left}px`;
        ring.style.top = `${clientY - top}px`;
        timers = [
          setTimeout(() => container.append(ring), RING_DELAY),
          setTimeout(() => {
            const { lat, lng } = map.mouseEventToLatLng(event);
            stop();
            isHeld = true;
            buzz();
            handleHold({ lat, lon: lng });
          }, HOLD_TIME),
        ];
      },
      pointermove({ clientX, clientY }: PointerEvent) {
        if (start && Math.hypot(clientX - start.clientX, clientY - start.clientY) > SLACK) stop();
      },
      pointerup: stop,
      pointercancel: stop,
      click(event: MouseEvent) {
        if (isHeld) ignore(event);
        isHeld = false;
      },
      // Android tells it too: whichever comes first.
      contextmenu(event: MouseEvent) {
        if (isHeld) ignore(event);
        else if (start) isHeld = true;
        stop();
      },
    };
    const entries = Object.entries(listeners) as [string, EventListener][];
    for (const [name, listener] of entries) container.addEventListener(name, listener, true);
    return () => {
      stop();
      for (const [name, listener] of entries) container.removeEventListener(name, listener, true);
    };
  }, [mapRef]);
}
