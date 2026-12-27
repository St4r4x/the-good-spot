import { useEffect, useEffectEvent } from "react";

type CloseWatcher = EventTarget & { destroy: () => void };

// The Back button of Android closes this rather than the screen. So does Escape on a computer.
// Only Chrome has it: elsewhere, there is a button.
export function useCloseWatcher(onClose: () => void): void {
  const handleClose = useEffectEvent(onClose);
  useEffect(() => {
    const { CloseWatcher } = window as { CloseWatcher?: new () => CloseWatcher };
    if (!CloseWatcher) return;
    const watcher = new CloseWatcher();
    watcher.addEventListener("close", () => handleClose());
    return () => watcher.destroy();
  }, []);
}
