import { AccountMenu } from "@/components/account-menu";
import { Logo } from "@/components/logo";
import { MapCredits } from "@/components/map/map-credits";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

type PanelProps = {
  accountEmail: string;
  // The search in short, once there is one. Hidden while it is being edited.
  summary: ReactNode | null;
  onEdit: () => void;
  // While a zone is being computed: its result closes the form.
  isEditDisabled: boolean;
  children: ReactNode;
};

// One floating panel on desktop. On mobile its two parts split up: a bar above
// the map and a sheet below, so that the zone stays visible in between.
export function Panel({ accountEmail, summary, onEdit, isEditDisabled, children }: PanelProps) {
  return (
    <section
      aria-label="Votre recherche"
      className="contents md:absolute md:top-4 md:left-4 md:z-10 md:flex md:max-h-[calc(100dvh-2rem)] md:w-[380px] md:flex-col md:overflow-hidden md:rounded-xl md:bg-card md:shadow-floating"
    >
      <div className="absolute inset-x-3 top-3 z-10 flex items-center gap-1 rounded-xl bg-card py-1.5 pr-1.5 pl-3 shadow-floating md:static md:grid md:shrink-0 md:grid-cols-[1fr_auto] md:gap-y-1 md:rounded-none md:border-b md:border-border md:py-2 md:pr-3 md:pl-4 md:shadow-none">
        <Logo className={cn("min-h-11 flex-1", summary && "hidden md:flex")} />
        <div className="order-last md:order-none md:justify-self-end">
          <AccountMenu email={accountEmail} />
        </div>
        {summary && (
          <>
            <div className="min-w-0 flex-1 md:pb-1">{summary}</div>
            <Button
              type="button"
              variant="outline"
              onClick={onEdit}
              disabled={isEditDisabled}
              className="border-transparent px-3 text-primary md:border-input md:px-4 md:text-foreground"
            >
              Modifier
            </Button>
          </>
        )}
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex flex-col items-end md:contents">
        <MapCredits />
        <div
          data-map-panel
          className="pointer-events-auto max-h-[62dvh] w-full overflow-y-auto rounded-t-2xl bg-card shadow-floating md:relative md:max-h-none md:min-h-0 md:rounded-none md:shadow-none"
        >
          {children}
        </div>
      </div>
    </section>
  );
}
