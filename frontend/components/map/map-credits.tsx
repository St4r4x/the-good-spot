import { MAP_SOURCES } from "@/lib/map-sources";

// On mobile, the sheet covers the mention Leaflet adds at the bottom of the map.
export function MapCredits() {
  return (
    <p className="pointer-events-auto rounded-tl-md bg-card/80 px-2 py-0.5 text-[11px] text-foreground md:hidden">
      ©{" "}
      {Object.values(MAP_SOURCES).map(({ name, url }, i) => (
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
