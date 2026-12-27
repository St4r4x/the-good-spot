import { MAP_SOURCES, type MapSource } from "@/lib/map-sources";
import { cn } from "@/lib/utils";

type MapCreditsProps = {
  sources?: MapSource[];
  // Leaflet adds nothing there, even on a computer.
  isAlways?: boolean;
};

// On mobile, in place of the mention Leaflet adds, which is longer.
export function MapCredits({ sources = Object.values(MAP_SOURCES), isAlways }: MapCreditsProps) {
  return (
    <p
      className={cn(
        "pointer-events-auto self-end rounded-tl-md bg-card/80 px-2 py-0.5 text-[11px] text-foreground",
        !isAlways && "md:hidden"
      )}
    >
      ©{" "}
      {sources.map(({ name, url }, i) => (
        <span key={url}>
          {i > 0 && " · "}
          <a href={url} className="underline-offset-2 hover:underline">
            {name}
          </a>
        </span>
      ))}
    </p>
  );
}
