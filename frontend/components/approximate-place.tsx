import { ViewLink } from "@/components/view-link";
import { isTownOnly, type HousingMarker } from "@/lib/housing";
import { useFocus } from "@/lib/use-focus";

type ApproximatePlaceProps = {
  housing: HousingMarker;
  // Not before the workplaces are placed: the trips come with the address.
  canLocate: boolean;
  takesFocus: boolean;
};

// How well it is known where the housing is, and how to say more.
export function ApproximatePlace({ housing, canLocate, takesFocus }: ApproximatePlaceProps) {
  const ref = useFocus<HTMLAnchorElement>(takesFocus && canLocate);
  return (
    <div className="flex min-h-11 items-center justify-between gap-3 text-[15px]">
      <p>
        {isTownOnly(housing) ? "Seule la ville est connue" : <>Lieu à {housing.locationMeters}&nbsp;m près</>}
      </p>
      {canLocate && (
        <ViewLink
          ref={ref}
          to={{ space: "homes", home: housing.id, isPlacing: true }}
          className="-mr-2 flex min-h-11 items-center rounded-lg px-2 font-semibold text-primary outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          Préciser
        </ViewLink>
      )}
    </div>
  );
}
