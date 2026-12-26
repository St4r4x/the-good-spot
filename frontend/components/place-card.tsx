import type { Poi } from "@/lib/api";
import { mapsLink, type PlaceDetails } from "@/lib/place-details";
import { poiLabel, sportLabel } from "@/lib/pois";
import { Clock, type LucideIcon } from "lucide-react";

// These are shown in the popups of the map: no paragraphs, which Leaflet spaces out.

type FactProps = { icon: LucideIcon; children: React.ReactNode; detail?: string };

export function CardFact({ icon: Icon, children, detail }: FactProps) {
  return (
    <li className="flex gap-2">
      <Icon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      <div>
        {children}
        {detail && <div className="text-muted-foreground">{detail}</div>}
      </div>
    </li>
  );
}

const outside = { target: "_blank", rel: "noopener noreferrer" };

type LinksProps = { web?: string; phone?: string; maps: { label: string; url: string } | null };

export function CardLinks({ web, phone, maps }: LinksProps) {
  if (!web && !phone && !maps) return null;
  return (
    <div className="popup-actions">
      {web && (
        <a href={web} {...outside}>
          Site web
        </a>
      )}
      {phone && <a href={`tel:${phone.replaceAll(" ", "")}`}>Appeler</a>}
      {maps && (
        <a href={maps.url} {...outside}>
          {maps.label}
        </a>
      )}
    </div>
  );
}

export function PlaceCard({ poi, details = {} }: { poi: Poi; details?: PlaceDetails }) {
  const { hours, phone, web, address } = details;
  const facts = [poi.name && sportLabel(poi), address].filter(Boolean).join(" · ");
  return (
    <>
      <strong>{poiLabel(poi)}</strong>
      {facts && <div className="text-muted-foreground">{facts}</div>}
      {hours && (
        <ul className="mt-2">
          <CardFact icon={Clock} detail="Horaires indicatifs">
            {hours.map(([days, times]) => (
              <div key={days}>
                {days} : {times}
              </div>
            ))}
          </CardFact>
        </ul>
      )}
      <CardLinks web={web} phone={phone} maps={mapsLink(poi, address)} />
    </>
  );
}
