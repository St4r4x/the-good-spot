import { NoSharedZone } from "@/components/no-shared-zone";
import { Button, buttonVariants } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { ViewLink } from "@/components/view-link";
import type { Person } from "@/lib/people";
import type { ReactNode } from "react";

type ZoneStatusProps = {
  isComputing: boolean;
  // Why the last one could not be computed.
  error: string | null;
  // The zone of each person is known. They may have none in common.
  hasZone: boolean;
  isShared: boolean;
  isEstimated: boolean;
  isUnsaved: boolean;
  hasHousings: boolean;
  people: [Person, Person];
  limits: [number, number];
  onTryDuration: (minutes: number) => void;
  onCompute: () => void;
  onSave: () => void;
  className?: string;
  // How to go on once the zone is ready, before any housing is tested.
  nextStep: ReactNode;
};

type NoticeProps = { role: "status" | "alert"; children: ReactNode; onRetry: () => void };

function Notice({ role, children, onRetry }: NoticeProps) {
  return (
    <div role={role} className="flex items-center gap-2 text-sm">
      <p className={role === "alert" ? "flex-1 text-destructive" : "flex-1 text-muted-foreground"}>
        {children}
      </p>
      <Button type="button" variant="outline" onClick={onRetry}>
        Réessayer
      </Button>
    </div>
  );
}

// What there is to say about the zone, or nothing.
export function ZoneStatus({
  isComputing,
  error,
  hasZone,
  isShared,
  isEstimated,
  isUnsaved,
  hasHousings,
  people,
  limits,
  onTryDuration,
  onCompute,
  onSave,
  className,
  nextStep,
}: ZoneStatusProps) {
  if (isComputing) {
    return (
      <div className={className}>
        <p role="status" className="flex items-center gap-3 text-sm font-semibold">
          <Spinner />
          Calcul de votre zone commune…
        </p>
      </div>
    );
  }
  const isReady = hasZone && isShared && !hasHousings;
  if (!error && (!hasZone || isShared) && !isReady && !isUnsaved && !isEstimated) return null;
  return (
    <div className={className}>
      {error && (
        <div role="alert" className="flex flex-col gap-3 text-sm">
          <p>
            <b>Votre zone n&apos;a pas pu être calculée.</b> {error}
          </p>
          {!hasZone && (
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={onCompute}>
                Réessayer
              </Button>
              <ViewLink
                to={{ space: "project", page: "trajets" }}
                className={buttonVariants({ className: "flex-1" })}
              >
                Régler nos trajets
              </ViewLink>
            </div>
          )}
        </div>
      )}
      {hasZone && !isShared && (
        <NoSharedZone people={people} limits={limits} onTryDuration={onTryDuration} />
      )}
      {isReady && (
        <div className="flex flex-col gap-3">
          <div role="status">
            <h2 className="font-heading text-xl font-bold text-balance">Votre zone commune est prête</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Testez l&apos;adresse d&apos;une annonce pour voir vos deux trajets.
            </p>
          </div>
          {nextStep}
        </div>
      )}
      {isUnsaved && (
        <Notice role="alert" onRetry={onSave}>
          Votre recherche n&apos;a pas pu être enregistrée.
        </Notice>
      )}
      {isEstimated && (
        <Notice role="status" onRetry={onCompute}>
          Les horaires des transports ne répondent pas : zone estimée.
        </Notice>
      )}
    </div>
  );
}
