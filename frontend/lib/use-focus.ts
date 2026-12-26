import { useEffect, useRef } from "react";

// What was touched to change screen is gone with the previous one: this says where to go on from.
export function useFocus<T extends HTMLElement>(takesFocus: boolean) {
  const ref = useRef<T>(null);
  useEffect(() => {
    if (takesFocus) ref.current?.focus();
  }, [takesFocus]);
  return ref;
}
