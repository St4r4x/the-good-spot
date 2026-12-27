import { useLayoutEffect, useRef, type RefObject } from "react";
import { isCalm } from "./use-touch";

// Rows that change places glide to the new one, so that they can be followed. Returns what to call
// before that can happen: other things may have moved them since.
export function useGlide(ref: RefObject<HTMLElement | null>, order: string): () => void {
  const topsRef = useRef(new Map<Element, number>());

  function note() {
    const rows = [...(ref.current?.children ?? [])] as HTMLElement[];
    topsRef.current = new Map(rows.map((row) => [row, row.offsetTop]));
  }

  useLayoutEffect(() => {
    for (const [row, top] of topsRef.current) {
      const distance = row.isConnected ? top - (row as HTMLElement).offsetTop : 0;
      if (!distance || isCalm()) continue;
      row.animate([{ transform: `translateY(${distance}px)` }, { transform: "none" }], {
        duration: 320,
        easing: "cubic-bezier(0.2, 0.9, 0.3, 1)",
      });
    }
    note();
    // Only when they change places.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order]);

  return note;
}
