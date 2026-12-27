import { useCallback, useState } from "react";
import { useHash } from "./view";

// Forgotten as soon as another screen is shown. The second value sets it.
export function useUntilMove<T>(): [T | null, (value: T | null) => void] {
  const hash = useHash();
  const [kept, setKept] = useState<{ hash: string; value: T } | null>(null);
  if (kept && kept.hash !== hash) setKept(null);
  const keep = useCallback(
    (value: T | null) => setKept(value === null ? null : { hash: window.location.hash, value }),
    []
  );
  return [kept && kept.hash === hash ? kept.value : null, keep];
}
