import { Button, buttonVariants } from "@/components/ui/button";
import { ViewLink } from "@/components/view-link";
import { NO_ANSWERS, questionsFor } from "@/lib/buyer";
import type { HousingMarker } from "@/lib/housing";
import { useFocus } from "@/lib/use-focus";
import { cn } from "@/lib/utils";

type AidsInviteProps = { housing: HousingMarker; takesFocus: boolean; onPutOff: () => void };

// Once the price is known: half of what decides the aids.
export function AidsInvite({ housing: { id, isNew }, takesFocus, onPutOff }: AidsInviteProps) {
  const ref = useFocus<HTMLAnchorElement>(takesFocus);
  const titleId = `${id}-invite`;
  return (
    <section aria-labelledby={titleId} className="mx-5 mb-4 flex flex-col rounded-xl bg-muted p-4 pb-1.5">
      <h3 id={titleId} className="font-heading text-xl leading-tight font-bold text-balance">
        Quelles aides pour acheter ce logement ?
      </h3>
      <p className="pt-2 pb-3.5 text-[15px] leading-snug text-pretty">
        {isNew
          ? "Son prix est connu. Avec vos réponses, le site calcule votre prêt à taux zéro et les autres aides."
          : "Son prix est connu. Avec vos réponses, le site calcule les prêts et les réductions auxquels vous avez droit."}
      </p>
      <ViewLink
        ref={ref}
        to={{ space: "homes", home: id, topic: "aides" }}
        className={cn(buttonVariants(), "h-12")}
      >
        Répondre à {questionsFor(NO_ANSWERS).length} questions
      </ViewLink>
      <Button variant="ghost" onClick={onPutOff} className="text-muted-foreground">
        Plus tard
      </Button>
    </section>
  );
}
