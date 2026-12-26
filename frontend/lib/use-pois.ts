import { useEffect, useMemo, useRef, useState } from "react";
import { ApiError, fetchPois, type Poi, type PoiGroup } from "./api";
import type { PolygonFeature } from "./geo";
import { poiBbox, poisInZone } from "./pois";

const PARTIAL_MESSAGE =
  "OpenStreetMap ne répond pas : la liste des lieux est incomplète. Réessayez dans quelques minutes.";

type Loaded = {
  zone: PolygonFeature | null;
  pois: Poi[];
  issues: Partial<Record<PoiGroup, string>>;
};

// The places of `groups` in `zone`. Each group is asked for once per zone, or
// again the next time it is shown when the first answer failed or was partial.
export function usePois(
  zone: PolygonFeature | null,
  groups: PoiGroup[]
): { pois: Poi[]; error: string | null } {
  const [loaded, setLoaded] = useState<Loaded>({ zone: null, pois: [], issues: {} });
  const asked = useRef<{ zone: PolygonFeature | null; groups: Set<PoiGroup> }>({
    zone: null,
    groups: new Set(),
  });

  useEffect(() => {
    if (!zone) return;
    if (asked.current.zone !== zone) asked.current = { zone, groups: new Set() };
    const current = asked.current;
    const missing = groups.filter((g) => !current.groups.has(g));
    if (missing.length === 0) return;
    missing.forEach((g) => current.groups.add(g));

    function settle(found: Poi[], issue?: string) {
      if (asked.current !== current) return;
      if (issue) missing.forEach((g) => current.groups.delete(g));
      setLoaded((prev) => {
        const isSameZone = prev.zone === zone;
        const others = isSameZone ? prev.pois.filter((p) => !missing.includes(p.group)) : [];
        return {
          zone,
          pois: [...others, ...found],
          issues: {
            ...(isSameZone && prev.issues),
            ...Object.fromEntries(missing.map((g) => [g, issue])),
          },
        };
      });
    }

    fetchPois(poiBbox(zone), missing)
      .then(({ pois, partial }) =>
        settle(poisInZone(pois, zone), partial ? PARTIAL_MESSAGE : undefined)
      )
      .catch((err) =>
        settle([], err instanceof ApiError ? err.message : "Une erreur est survenue.")
      );
  }, [zone, groups]);

  return useMemo(() => {
    if (loaded.zone !== zone) return { pois: [], error: null };
    return {
      pois: loaded.pois.filter((p) => groups.includes(p.group)),
      error: groups.map((g) => loaded.issues[g]).find(Boolean) ?? null,
    };
  }, [loaded, zone, groups]);
}
