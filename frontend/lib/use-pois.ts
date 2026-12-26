import { useEffect, useMemo, useRef, useState } from "react";
import { ApiError, fetchPois, type Poi, type PoiGroup } from "./api";
import type { PolygonFeature } from "./geo";
import { poisInZone, searchArea } from "./pois";

const PARTIAL_MESSAGE =
  "OpenStreetMap ne répond pas : la liste des lieux est incomplète. Réessayez dans quelques minutes.";

type Loaded = {
  zone: PolygonFeature | null;
  pois: Poi[];
  around: Poi[];
  // What went wrong with each group that was answered, if anything.
  issues: Partial<Record<PoiGroup, string | undefined>>;
};

const NOTHING: Loaded = { zone: null, pois: [], around: [], issues: {} };

type Places = {
  // In the zone.
  pois: Poi[];
  // The same, and those near the zone.
  around: Poi[];
  // Groups whose places are all there.
  complete: PoiGroup[];
  error: string | null;
};

// The places of `groups` in `zone`. Each group is asked for once per zone, or
// again the next time it is shown when the first answer failed or was partial.
export function usePois(
  zone: PolygonFeature | null,
  groups: PoiGroup[]
): Places {
  const [loaded, setLoaded] = useState<Loaded>(NOTHING);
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

    function settle(around: Poi[], issue?: string) {
      if (asked.current !== current) return;
      const pois = poisInZone(around, zone!);
      if (issue) missing.forEach((g) => current.groups.delete(g));
      setLoaded((prev) => {
        const known = prev.zone === zone ? prev : NOTHING;
        const others = (list: Poi[]) => list.filter((p) => !missing.includes(p.group));
        return {
          zone,
          pois: [...others(known.pois), ...pois],
          around: [...others(known.around), ...around],
          issues: { ...known.issues, ...Object.fromEntries(missing.map((g) => [g, issue])) },
        };
      });
    }

    fetchPois(searchArea(zone), missing)
      .then(({ pois, partial }) => settle(pois, partial ? PARTIAL_MESSAGE : undefined))
      .catch((err) =>
        settle([], err instanceof ApiError ? err.message : "Une erreur est survenue.")
      );
  }, [zone, groups]);

  return useMemo(() => {
    const { pois, around, issues } = loaded.zone === zone ? loaded : NOTHING;
    return {
      pois: pois.filter((p) => groups.includes(p.group)),
      around: around.filter((p) => groups.includes(p.group)),
      complete: groups.filter((g) => g in issues && !issues[g]),
      error: groups.map((g) => issues[g]).find(Boolean) ?? null,
    };
  }, [loaded, zone, groups]);
}
