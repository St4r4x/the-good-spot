import { useEffect, useState } from "react";
import type { Home } from "./housing";

// Null when there is nothing to know there.
export type Answer<T> = T | null | "loading" | "error";

type Asked<T> = { ask: (home: Home) => Promise<T | null>; place: string; answer: Answer<T> };

// `ask` must be the same function from one render to the next.
export function useAnswer<T>(ask: (home: Home) => Promise<T | null>, home: Home): Answer<T> {
  const [last, setLast] = useState<Asked<T> | null>(null);
  const { lat, lon, resolvedAddress } = home;
  const place = `${lat},${lon},${resolvedAddress}`;
  useEffect(() => {
    let isCurrent = true;
    const keep = (answer: Answer<T>) => isCurrent && setLast({ ask, place, answer });
    ask({ lat, lon, resolvedAddress }).then(keep, () => keep("error"));
    return () => {
      isCurrent = false;
    };
  }, [ask, lat, lon, resolvedAddress, place]);
  return last && last.ask === ask && last.place === place ? last.answer : "loading";
}
