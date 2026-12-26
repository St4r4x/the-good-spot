import { useEffect, useMemo, useRef, useState } from "react";
import { ApiError, type Poi, type PoiGroup } from "./api";
import type { PolygonFeature } from "./geo";
import { searchPlaces } from "./places";
import { poisInZone, type Outline } from "./pois";

const PARTIAL_MESSAGE =
  "La liste des lieux est incomplète : seule l'Île-de-France est entièrement couverte.";

type Loaded = {
  zone: PolygonFeature | null;
  pois: Poi[];
  around: Poi[];
  within: Partial<Record<PoiGroup, Outline>>;
  // What went wrong with each group that was answered, if anything.
  issues: Partial<Record<PoiGroup, string | undefined>>;
};

const NOTHING: Loaded = { zone: null, pois: [], around: [], within: {}, issues: {} };

type Places = {
  // In the zone.
  pois: Poi[];
  // The same, and those further.
  around: Poi[];
  // Where the places of each group are all known. Nothing when some are missing anywhere.
  within: Partial<Record<PoiGroup, Outline>>;
  error: string | null;
};

// The places of `groups` in `zone`. Each group is asked for once per zone, or
// again the next time it is shown when the first answer failed.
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

    function settle(around: Poi[], outline: Outline | null, issue?: string) {
      if (asked.current !== current) return;
      const pois = poisInZone(around, zone!);
      setLoaded((prev) => {
        const known = prev.zone === zone ? prev : NOTHING;
        const others = (list: Poi[]) => list.filter((p) => !missing.includes(p.group));
        return {
          zone,
          pois: [...others(known.pois), ...pois],
          around: [...others(known.around), ...around],
          within: outline
            ? { ...known.within, ...Object.fromEntries(missing.map((g) => [g, outline])) }
            : known.within,
          issues: { ...known.issues, ...Object.fromEntries(missing.map((g) => [g, issue])) },
        };
      });
    }

    searchPlaces(zone, missing)
      .then(({ pois, within, partial }) =>
        settle(pois, within, partial ? PARTIAL_MESSAGE : undefined)
      )
      .catch((err) => {
        missing.forEach((g) => current.groups.delete(g));
        settle([], null, err instanceof ApiError ? err.message : "Une erreur est survenue.");
      });
  }, [zone, groups]);

  return useMemo(() => {
    const { pois, around, within, issues } = loaded.zone === zone ? loaded : NOTHING;
    return {
      pois: pois.filter((p) => groups.includes(p.group)),
      around: around.filter((p) => groups.includes(p.group)),
      within,
      error: groups.map((g) => issues[g]).find(Boolean) ?? null,
    };
  }, [loaded, zone, groups]);
}
