import { Button, buttonVariants } from "@/components/ui/button";
import { ViewLink } from "@/components/view-link";
import type { Person } from "@/lib/people";

const DURATIONS = [15, 20, 25, 30, 45, 60];

type NoSharedZoneProps = {
  people: [Person, Person];
  limits: [number, number];
  onTryDuration: (minutes: number) => void;
};

export function NoSharedZone({ people, limits, onTryDuration }: NoSharedZoneProps) {
  const longer = DURATIONS.filter((minutes) => minutes > Math.max(...limits)).slice(0, 3);
  return (
    <div className="flex flex-col gap-3">
      <div role="alert">
        <h2 className="font-heading text-xl font-bold text-balance">
          Vos deux zones ne se touchent pas encore
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {limits[0] === limits[1]
            ? `Avec ${limits[0]} min chacun, aucun endroit ne convient à vous deux.`
            : `Avec ${limits[0]} min pour ${people[0].inSentence} et ${limits[1]} min pour ${people[1].inSentence}, aucun endroit ne convient à vous deux.`}
          {longer.length > 0 && " Essayez une durée plus longue :"}
        </p>
      </div>
      {longer.length > 0 && (
        <div className="flex gap-2">
          {longer.map((minutes) => (
            <Button
              key={minutes}
              type="button"
              variant="outline"
              className="flex-1"
              onClick={() => onTryDuration(minutes)}
            >
              {minutes} min
            </Button>
          ))}
        </div>
      )}
      <ViewLink to={{ space: "project", page: "trajets" }} className={buttonVariants()}>
        Régler chaque trajet
      </ViewLink>
    </div>
  );
}
