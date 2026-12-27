import { useEffect, useRef, useState, type KeyboardEvent } from "react";

// Between two letters of someone who types.
const PAUSE_MS = 200;

type ComboboxOptions<T> = {
  id: string;
  // Never fails.
  ask: (query: string, signal: AbortSignal) => Promise<T[]>;
  onChoose: (option: T) => void;
  // Whether Enter takes the first one when none was pointed at.
  takesFirst?: boolean;
};

// What is offered under a field from what is typed in it, to choose with a finger or the keyboard.
export function useCombobox<T>({ id, ask, onChoose, takesFirst = false }: ComboboxOptions<T>) {
  // Null until there is an answer.
  const [found, setFound] = useState<T[] | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const searchRef = useRef<{ timer: number; controller: AbortController } | null>(null);
  const listId = `${id}-list`;
  const optionId = (i: number) => `${id}-option-${i}`;

  function stop() {
    if (!searchRef.current) return;
    window.clearTimeout(searchRef.current.timer);
    searchRef.current.controller.abort();
    searchRef.current = null;
  }
  useEffect(() => stop, []);

  function search(query: string, delay: number) {
    stop();
    const controller = new AbortController();
    const run = async () => {
      const options = await ask(query, controller.signal);
      if (controller.signal.aborted) return;
      searchRef.current = null;
      setFound(options);
      setActive(-1);
    };
    searchRef.current = { timer: window.setTimeout(run, delay), controller };
  }

  function close() {
    stop();
    setIsOpen(false);
    setFound(null);
    setActive(-1);
  }

  function choose(option: T) {
    close();
    onChoose(option);
  }

  function handleKeyDown(e: KeyboardEvent) {
    const count = found?.length ?? 0;
    if (e.key === "Escape") setIsOpen(false);
    else if (!count) return;
    else if (e.key === "ArrowDown") setActive((active + 1) % count);
    else if (e.key === "ArrowUp") setActive((active <= 0 ? count : active) - 1);
    else if (e.key !== "Enter") return;
    else if (active >= 0) choose(found![active]);
    // Otherwise the list is still about fewer letters.
    else if (takesFirst && !searchRef.current) choose(found![0]);
    else return;
    e.preventDefault();
  }

  return {
    found,
    isOpen,
    type(query: string) {
      setIsOpen(true);
      search(query, PAUSE_MS);
    },
    open: () => setIsOpen(true),
    searchNow: (query: string) => search(query, 0),
    close,
    // `isListed`: whether the list is on screen.
    inputProps: (isListed: boolean) => ({
      id,
      role: "combobox",
      "aria-autocomplete": "list" as const,
      "aria-expanded": isListed,
      "aria-controls": isListed ? listId : undefined,
      "aria-activedescendant": isListed && active >= 0 ? optionId(active) : undefined,
      onBlur: () => setIsOpen(false),
      onKeyDown: (e: KeyboardEvent) => isListed && handleKeyDown(e),
      // The one of the browser would cover the list.
      autoComplete: "off",
    }),
    listProps: { id: listId, role: "listbox" },
    optionProps: (i: number) => ({
      id: optionId(i),
      role: "option",
      "aria-selected": i === active,
      // The field keeps the focus: losing it closes the list.
      onMouseDown: (e: { preventDefault: () => void }) => e.preventDefault(),
      onClick: () => choose(found![i]),
    }),
  };
}
