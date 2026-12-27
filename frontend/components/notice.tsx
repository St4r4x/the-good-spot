"use client";

import { useEffect } from "react";

const TIME = 5000;

// What was just done, for a few seconds.
export type NoticeContent = { text: string; onUndo?: () => void };

type NoticeProps = {
  notice: NoticeContent | null;
  // Must be the same function from one render to the next.
  onClose: () => void;
};

export function Notice({ notice, onClose }: NoticeProps) {
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(onClose, TIME);
    return () => clearTimeout(timer);
  }, [notice, onClose]);

  return (
    // Always there, so that what comes in it is read aloud.
    <div
      role="status"
      className="pointer-events-none absolute inset-x-3 bottom-[calc(var(--bottom-nav)+--spacing(3))] z-20 md:inset-x-auto md:bottom-7 md:left-7 md:w-87"
    >
      {notice && (
        <div className="pointer-events-auto flex min-h-13 animate-in items-center gap-3 rounded-xl bg-foreground py-1 pr-1.5 pl-4 text-[15px] font-semibold text-card shadow-floating duration-200 fade-in slide-in-from-bottom-3 motion-reduce:animate-none">
          <span className="flex-1">{notice.text}</span>
          {notice.onUndo && (
            <button
              type="button"
              onClick={() => {
                onClose();
                notice.onUndo!();
              }}
              className="min-h-11 cursor-pointer rounded-lg px-3 underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-card/60"
            >
              Annuler
            </button>
          )}
        </div>
      )}
    </div>
  );
}
