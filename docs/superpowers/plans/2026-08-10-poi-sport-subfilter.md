# POI Sport Sub-Filter Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let users narrow the existing "Sport" POI group down to a precise sport (tennis, foot, padel, ...), using the OSM `sport=*` tag that Geoapify/Overpass already expose but the backend currently discards.

**Architecture:** The backend starts passing through a raw `sport` string field on POIs (no new endpoint, no new query param — pure additive field on the existing `/pois` response). The frontend does all translation/grouping/filtering client-side in `lib/pois.ts`, then a new row of dynamically-generated chips in `PoiFilters` lets the user narrow the already-fetched "Sport" POIs, applied at render time in the Leaflet marker-clustering effect.

**Tech Stack:** FastAPI (backend), Next.js/React + Leaflet + `leaflet.markercluster` (frontend), pytest + respx (backend tests), Vitest (frontend tests). No new dependencies.

## Global Constraints

- Spec: `docs/superpowers/specs/2026-08-10-poi-sport-subfilter-design.md` — read it before starting if anything below is ambiguous.
- OSM tags football/soccer as `sport=soccer`, never `sport=football` — do not "fix" this, it is correct upstream data.
- No new network calls: the sub-filter only operates on POIs already present in the `pois` array fetched by the existing `/pois` call.
- No new npm/pip dependencies.
- No new marker icons per sport — the existing generic `POI_GROUP_ICONS.sport` icon stays for every sport.
- The `sport` field must be read with `.get("sport")` (not `["sport"]`) wherever POI dicts already cached in Postgres (before this feature shipped) might reach that code — those cached dicts do not have the key and must not raise `KeyError`.
- No sub-filter selected (empty array) means **no restriction** — every Sport POI shows, matching current behavior.

---

### Task 1: Backend — capture the OSM `sport` tag on Geoapify-sourced POIs

**Files:**
- Modify: `backend/main.py:200-215` (`_geoapify_feature_to_poi`)
- Test: `backend/tests/test_main.py`

**Interfaces:**
- Consumes: nothing new.
- Produces: `_geoapify_feature_to_poi(feature, group_list)` now returns a dict with an additional `"sport": str | None` key (from `properties.datasource.raw.sport`). Task 3 relies on this key being present on every dict this function returns.

- [ ] **Step 1: Write the failing tests**

Add `_geoapify_feature_to_poi` to the existing import line at the top of `backend/tests/test_main.py`:

```python
from main import (
    GEOCODE_URL,
    ISOLINE_URL,
    PLACES_URL,
    ROUTING_URL,
    _geoapify_feature_to_poi,
    validate_mode,
)
```

Then add these two tests anywhere after the imports (e.g. right before `test_zone_requires_auth`):

```python
def test_geoapify_feature_to_poi_captures_sport_tag() -> None:
    feature = {
        "properties": {
            "categories": ["sport", "sport.pitch"],
            "datasource": {"raw": {"sport": "tennis"}},
        },
        "geometry": {"coordinates": [2.36, 48.86]},
    }
    poi = _geoapify_feature_to_poi(feature, ["sport"])
    assert poi["sport"] == "tennis"


def test_geoapify_feature_to_poi_sport_is_none_when_tag_absent() -> None:
    feature = {
        "properties": {"categories": ["sport", "sport.fitness"]},
        "geometry": {"coordinates": [2.36, 48.86]},
    }
    poi = _geoapify_feature_to_poi(feature, ["sport"])
    assert poi["sport"] is None
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd backend && .venv/bin/pytest tests/test_main.py -k geoapify_feature_to_poi -v`
Expected: FAIL with `KeyError: 'sport'` on both (the returned dict has no `"sport"` key yet).

- [ ] **Step 3: Write minimal implementation**

In `backend/main.py`, change `_geoapify_feature_to_poi`:

```python
def _geoapify_feature_to_poi(feature: dict, group_list: list[str]) -> dict | None:
    props = feature["properties"]
    group = group_for_categories(props.get("categories", []), group_list)
    if group is None:
        return None
    lon, lat = feature["geometry"]["coordinates"]
    raw = props.get("datasource", {}).get("raw", {})
    return {
        "lat": lat,
        "lon": lon,
        "name": props.get("name"),
        "group": group,
        "source": "geoapify",
        "osm_id": raw.get("osm_id"),
        "osm_type": raw.get("osm_type"),
        "sport": raw.get("sport"),
    }
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd backend && .venv/bin/pytest tests/test_main.py -k geoapify_feature_to_poi -v`
Expected: PASS (2 passed).

- [ ] **Step 5: Commit**

```bash
git add backend/main.py backend/tests/test_main.py
git commit -m "feat: capture OSM sport tag on Geoapify-sourced POIs"
```

---

### Task 2: Backend — capture the OSM `sport` tag on Overpass-sourced POIs

**Files:**
- Modify: `backend/overpass.py:83-93` (POI dict built inside `fetch_overpass_pois`)
- Test: `backend/tests/test_overpass.py`

**Interfaces:**
- Consumes: nothing new.
- Produces: every dict in the list returned by `fetch_overpass_pois(client, bbox)` now has a `"sport": str | None` key (from OSM element `tags.sport`). Task 3 relies on this key being present.

- [ ] **Step 1: Write the failing test, and fix the now-incomplete existing one**

In `backend/tests/test_overpass.py`, update the strict-equality assertion in `test_fetch_overpass_pois_maps_tags_to_groups` (the `pharmacy` dict has no `sport` tag, so it must show up as `None`):

```python
    pharmacy = next(p for p in result if p["osm_id"] == 603506496)
    assert pharmacy == {
        "lat": 48.8591061,
        "lon": 2.3538958,
        "name": "Pharmacie du Village",
        "group": "health",
        "source": "overpass",
        "osm_id": 603506496,
        "osm_type": "node",
        "sport": None,
    }
    pitch = next(p for p in result if p["osm_id"] == 12345)
    assert pitch["group"] == "sport"
    assert pitch["lat"] == 48.86 and pitch["lon"] == 2.36
    assert pitch["name"] is None
    assert pitch["sport"] is None
```

Then add a new test at the end of the file for the actual capture behavior:

```python
@pytest.mark.asyncio
@respx.mock
async def test_fetch_overpass_pois_captures_sport_tag() -> None:
    respx.post(OVERPASS_URL).mock(
        return_value=httpx.Response(
            200,
            json={
                "elements": [
                    {
                        "type": "way",
                        "id": 999,
                        "center": {"lat": 48.86, "lon": 2.36},
                        "tags": {"leisure": "pitch", "sport": "tennis"},
                    }
                ]
            },
        )
    )
    async with httpx.AsyncClient() as client:
        result = await fetch_overpass_pois(client, "2.30,48.80,2.40,48.90")
    assert result[0]["sport"] == "tennis"
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd backend && .venv/bin/pytest tests/test_overpass.py -v`
Expected: `test_fetch_overpass_pois_maps_tags_to_groups` FAILs (dict comparison missing `"sport"` key on the actual side), `test_fetch_overpass_pois_captures_sport_tag` FAILs with `KeyError: 'sport'`.

- [ ] **Step 3: Write minimal implementation**

In `backend/overpass.py`, inside `fetch_overpass_pois`, change the appended dict:

```python
        results.append(
            {
                "lat": lat,
                "lon": lon,
                "name": tags.get("name"),
                "group": group,
                "source": "overpass",
                "osm_id": element["id"],
                "osm_type": element["type"],
                "sport": tags.get("sport"),
            }
        )
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd backend && .venv/bin/pytest tests/test_overpass.py -v`
Expected: PASS (all tests in the file).

- [ ] **Step 5: Commit**

```bash
git add backend/overpass.py backend/tests/test_overpass.py
git commit -m "feat: capture OSM sport tag on Overpass-sourced POIs"
```

---

### Task 3: Backend — expose `sport` on the `/pois` response

**Files:**
- Modify: `backend/main.py:373-384` (`results` list comprehension inside the `/pois` endpoint)
- Test: `backend/tests/test_main.py` (`test_pois_happy_path`, plus a new cache-compatibility test)

**Interfaces:**
- Consumes: `sport` key produced by Task 1 (Geoapify) and Task 2 (Overpass) on internal POI dicts. Must use `.get("sport")` — POI dicts read back from `poi_cache_tiles` rows written before this feature shipped do not have this key at all.
- Produces: the JSON response of `GET /pois` now has `"sport": string | null` on every item of `"pois"`. Task 4 (frontend `Poi` type) relies on this field existing on the wire.

- [ ] **Step 1: Write the failing tests**

In `backend/tests/test_main.py`, update `test_pois_happy_path`'s mocked feature and expectations:

```python
@respx.mock
def test_pois_happy_path(client, auth_headers) -> None:
    geoapify_route = respx.get(PLACES_URL).mock(
        return_value=httpx.Response(
            200,
            json={
                "features": [
                    {
                        "properties": {
                            "name": "École Jules Ferry",
                            "categories": ["education", "education.school"],
                        },
                        "geometry": {"coordinates": [2.35, 48.85]},
                    },
                    {
                        "properties": {
                            "categories": ["sport", "sport.pitch"],
                            "datasource": {"raw": {"sport": "soccer"}},
                        },
                        "geometry": {"coordinates": [2.36, 48.86]},
                    },
                ]
            },
        )
    )
    respx.post(OVERPASS_URL).mock(
        return_value=httpx.Response(200, json={"elements": []})
    )

    resp = client.get(
        "/pois",
        params={"bbox": "2.3,48.8,2.4,48.9", "groups": "education,sport"},
        headers=auth_headers(),
    )
    assert resp.status_code == 200
    body = resp.json()
    assert len(body["pois"]) == 2
    assert body["pois"][0] == {
        "lat": 48.85,
        "lon": 2.35,
        "name": "École Jules Ferry",
        "group": "education",
        "sport": None,
    }
    assert body["pois"][1] == {
        "lat": 48.86,
        "lon": 2.36,
        "name": None,
        "group": "sport",
        "sport": "soccer",
    }

    request = geoapify_route.calls.last.request
    assert "education.school" in request.url.params["categories"]
    assert "sport.pitch" in request.url.params["categories"]
    assert request.url.params["filter"] == "rect:2.3,48.8,2.4,48.9"
    assert request.url.params["limit"] == "500"
```

Add a new test right after it for cache backward-compatibility (a tile cached before this feature shipped has POI dicts with no `"sport"` key at all):

```python
@respx.mock
def test_pois_handles_pre_existing_cached_tiles_without_sport_field(
    client, auth_headers, fake_pool
) -> None:
    # bbox "2.35,48.85,2.36,48.86" maps to exactly tile (235, 4885) (see
    # poi_tiles.tile_for_point/bbox_to_tiles) — pre-caching only that tile
    # means missing_tiles is empty, so the endpoint never attempts a live
    # Geoapify/Overpass fetch. No respx routes are registered on purpose:
    # if the implementation regressed and tried a live call anyway, respx
    # would raise on the unmocked request instead of silently succeeding.
    fake_pool.rows[(235, 4885)] = {
        "pois": [
            {"lat": 48.855, "lon": 2.355, "name": "Vieux Gymnase", "group": "sport"}
        ],
        "fetched_at": datetime.now(timezone.utc),
    }

    resp = client.get(
        "/pois",
        params={"bbox": "2.35,48.85,2.36,48.86", "groups": "sport"},
        headers=auth_headers(),
    )
    assert resp.status_code == 200
    assert resp.json()["pois"] == [
        {
            "lat": 48.855,
            "lon": 2.355,
            "name": "Vieux Gymnase",
            "group": "sport",
            "sport": None,
        }
    ]
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd backend && .venv/bin/pytest tests/test_main.py -k "pois_happy_path or pre_existing_cached_tiles" -v`
Expected: both FAIL on dict equality — the endpoint doesn't add a `"sport"` key to its output yet, so the actual response dicts are missing that key entirely (this is a plain `AssertionError`, not a `KeyError`: the current code never reads `poi["sport"]`, it just doesn't produce that field). If you implement Step 3 with `poi["sport"]` instead of `poi.get("sport")`, re-running after that change would instead raise a real `KeyError` on the pre-existing-cache test, since that cached dict has no `"sport"` key at all — that's exactly the regression this test exists to catch.

- [ ] **Step 3: Write minimal implementation**

In `backend/main.py`, change the `results` list comprehension at the end of the `/pois` endpoint:

```python
    results = [
        {
            "lat": poi["lat"],
            "lon": poi["lon"],
            "name": poi["name"],
            "group": poi["group"],
            "sport": poi.get("sport"),
        }
        for poi in all_pois
        if poi["group"] in group_list
        and min_lon <= poi["lon"] <= max_lon
        and min_lat <= poi["lat"] <= max_lat
    ]
    return {"pois": results}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd backend && .venv/bin/pytest tests/ -v`
Expected: all tests PASS (full backend suite, to also confirm the other `/pois` tests' strict dict-equality assertions — check `test_pois_partial_cache_hit_does_not_duplicate_pois_from_cached_tiles` and similar don't assert full dict equality; they only check `poi["name"]`, so they're unaffected).

- [ ] **Step 5: Commit**

```bash
git add backend/main.py backend/tests/test_main.py
git commit -m "feat: expose sport field on the /pois endpoint response"
```

---

### Task 4: Frontend — sport label/grouping/filtering pure logic

**Files:**
- Modify: `frontend/lib/api.ts:30-35` (`Poi` type)
- Modify: `frontend/lib/pois.ts` (insert after `DEFAULT_NAMES`, i.e. after line 57)
- Test: `frontend/lib/pois.test.ts`

**Interfaces:**
- Consumes: `sport?: string | null` field now present on POIs returned by `fetchPois` (Task 3).
- Produces:
  - `sportLabel(poi: Poi): string` — French label for a POI's sport, or `"Autres sports"`; for non-`"sport"`-group POIs, delegates to the existing `poiLabel`.
  - `sportsInZone(pois: Poi[]): string[]` — distinct sport labels present among the Sport-group POIs in `pois`, alphabetical, with `"Autres sports"` always last if present.
  - `filterBySport(pois: Poi[], selectedSports: string[]): Poi[]` — `pois` unchanged if `selectedSports` is empty; otherwise keeps every non-`"sport"`-group POI plus only the Sport-group POIs whose `sportLabel` is in `selectedSports`.
  These three are consumed by Task 5 (`PoiFilters`) and Task 6 (`IsochroneMap`).

- [ ] **Step 1: Write the failing tests**

In `frontend/lib/pois.test.ts`, update the import line:

```ts
import { filterBySport, nearestPoi, poiBbox, poiLabel, poisInZone, sportLabel, sportsInZone } from "./pois";
```

Add these `describe` blocks after the existing `poiLabel` block:

```ts
describe("sportLabel", () => {
  const poi = (over: Partial<Poi>): Poi => ({
    lat: 0,
    lon: 0,
    name: null,
    group: "sport",
    sport: null,
    ...over,
  });

  it("translates a known OSM sport tag to a French label", () => {
    expect(sportLabel(poi({ sport: "tennis" }))).toBe("Tennis");
  });

  it('falls back to "Autres sports" for an unknown sport tag', () => {
    expect(sportLabel(poi({ sport: "cricket" }))).toBe("Autres sports");
  });

  it('falls back to "Autres sports" when the sport tag is absent', () => {
    expect(sportLabel(poi({ sport: null }))).toBe("Autres sports");
  });

  it("uses the group's default label for POIs outside the Sport group", () => {
    expect(sportLabel({ lat: 0, lon: 0, name: null, group: "education" })).toBe(
      "École"
    );
  });
});

describe("sportsInZone", () => {
  const poi = (over: Partial<Poi>): Poi => ({
    lat: 0,
    lon: 0,
    name: null,
    group: "sport",
    ...over,
  });

  it('returns distinct sport labels sorted alphabetically, with "Autres sports" last', () => {
    const pois = [
      poi({ sport: "tennis" }),
      poi({ sport: "soccer" }),
      poi({ sport: null }),
      poi({ sport: "tennis" }),
    ];
    expect(sportsInZone(pois)).toEqual(["Foot", "Tennis", "Autres sports"]);
  });

  it("ignores POIs outside the Sport group", () => {
    const pois: Poi[] = [
      poi({ sport: "tennis" }),
      { lat: 0, lon: 0, name: null, group: "education" },
    ];
    expect(sportsInZone(pois)).toEqual(["Tennis"]);
  });
});

describe("filterBySport", () => {
  const sportPoi = (over: Partial<Poi>): Poi => ({
    lat: 0,
    lon: 0,
    name: null,
    group: "sport",
    ...over,
  });
  const educationPoi: Poi = { lat: 0, lon: 0, name: null, group: "education" };

  it("returns all POIs unchanged when no sport is selected", () => {
    const pois = [sportPoi({ sport: "tennis" }), educationPoi];
    expect(filterBySport(pois, [])).toEqual(pois);
  });

  it("keeps only sport POIs matching a selected label, leaving other groups untouched", () => {
    const tennis = sportPoi({ sport: "tennis" });
    const soccer = sportPoi({ sport: "soccer" });
    expect(filterBySport([tennis, soccer, educationPoi], ["Tennis"])).toEqual([
      tennis,
      educationPoi,
    ]);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd frontend && npx vitest run lib/pois.test.ts`
Expected: FAIL — `sportLabel`, `sportsInZone`, `filterBySport` are not exported by `./pois` yet (TypeScript/import error).

- [ ] **Step 3: Write minimal implementation**

In `frontend/lib/api.ts`, extend the `Poi` type:

```ts
export type Poi = {
  lat: number;
  lon: number;
  name: string | null;
  group: PoiGroup;
  sport?: string | null;
};
```

In `frontend/lib/pois.ts`, insert after `DEFAULT_NAMES` (after line 57) and before `poiBbox`:

```ts
export const SPORT_LABELS: Record<string, string> = {
  tennis: "Tennis",
  soccer: "Foot",
  padel: "Padel",
  basketball: "Basket",
  multi: "Terrain multisports",
  swimming: "Natation",
  athletics: "Athlétisme",
  climbing: "Escalade",
  volleyball: "Volley",
  badminton: "Badminton",
  table_tennis: "Tennis de table",
};

const OTHER_SPORTS_LABEL = "Autres sports";

export function sportLabel(poi: Poi): string {
  if (poi.group !== "sport") return poiLabel(poi);
  return (poi.sport && SPORT_LABELS[poi.sport]) || OTHER_SPORTS_LABEL;
}

export function sportsInZone(pois: Poi[]): string[] {
  const labels = new Set(
    pois.filter((p) => p.group === "sport").map((p) => sportLabel(p))
  );
  const sorted = [...labels]
    .filter((l) => l !== OTHER_SPORTS_LABEL)
    .sort((a, b) => a.localeCompare(b));
  return labels.has(OTHER_SPORTS_LABEL) ? [...sorted, OTHER_SPORTS_LABEL] : sorted;
}

export function filterBySport(pois: Poi[], selectedSports: string[]): Poi[] {
  if (selectedSports.length === 0) return pois;
  return pois.filter(
    (p) => p.group !== "sport" || selectedSports.includes(sportLabel(p))
  );
}
```

Note: `poiLabel` is defined further down in the same file (line 68) — since these are all top-level `function` declarations in the same module, hoisting makes the forward reference from `sportLabel` fine either way, but keep `sportLabel`/`sportsInZone`/`filterBySport` placed right after `DEFAULT_NAMES` as specified so the group-config constants stay together at the top of the file.

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd frontend && npx vitest run lib/pois.test.ts`
Expected: PASS (all tests in the file, including the pre-existing ones).

- [ ] **Step 5: Commit**

```bash
git add frontend/lib/api.ts frontend/lib/pois.ts frontend/lib/pois.test.ts
git commit -m "feat: add sport label/grouping/filtering logic for POI sub-filter"
```

---

### Task 5: Frontend — dynamic sport sub-filter chips in `PoiFilters`

**Files:**
- Modify: `frontend/components/poi-filters.tsx`
- Modify: `frontend/components/isochrone-app.tsx`
- Modify: `frontend/components/onboarding-wizard.tsx:152`

**Interfaces:**
- Consumes: `sportsInZone` from Task 4.
- Produces: `PoiFiltersProps` gains `pois: Poi[]`, `selectedSports: string[]`, `onSportsChange: (sports: string[]) => void`. Task 6 does not consume this component directly, but `isochrone-app.tsx`'s new `selectedSports` state (produced here) is passed to `IsochroneMap` in Task 6.

Two reconciliation effects keep `selectedSports` honest, per the spec's "Erreurs & cas vides" section: (1) unchecking "Sport" clears the sub-filter, (2) a previously-selected sport label that stops existing in the currently loaded POIs (zone changed) is silently dropped from the selection — not just hidden from the chip row — so it can't reappear unexpectedly if that label resurfaces later without the user re-picking it.

No automated test for this step: this repo does not unit-test Leaflet/panel UI components (see `docs/superpowers/specs/2026-07-11-poi-map-design.md`, "Tests" section — "Pas de test de composant pour le rendu carte/clustering"), and there is no existing test file for `poi-filters.tsx` to extend. Verify manually in the browser (Step 3 below) and keep the existing automated suites green (Step 2 baseline / Step 4 regression).

- [ ] **Step 1: Note the manual verification you'll do after implementing**

After Step 3, you will: run the dev server, sign in, compute a common zone, tick "Sport" in the POI filters, and confirm a second row of chips appears (one per distinct sport actually present in the loaded POIs, plus "Autres sports" if applicable), that clicking a chip visually filters the map markers, and that unticking "Sport" makes the chip row disappear and resets the selection. Also confirm that recomputing the zone to one without a previously-selected sport drops that chip's selection (it won't be visibly obvious beyond the chip disappearing — the important part is verified by reading the code: `selectedSports` is pruned, not just the chip hidden).

- [ ] **Step 2: Run the full frontend suite to confirm a clean baseline before touching these files**

Run: `cd frontend && npm test`
Expected: PASS (31 tests, same as the pre-implementation baseline — nothing here touches `pois.ts` logic already covered by Task 4).

- [ ] **Step 3: Implement**

In `frontend/components/poi-filters.tsx`, replace the whole file:

```tsx
"use client";

import type { Poi, PoiGroup } from "@/lib/api";
import { POI_GROUPS_ORDER, POI_GROUP_ICONS, POI_GROUP_LABELS, sportsInZone } from "@/lib/pois";
import { cn } from "@/lib/utils";

type PoiFiltersProps = {
  selected: PoiGroup[];
  onChange: (groups: PoiGroup[]) => void;
  disabled: boolean;
  error: string | null;
  pois: Poi[];
  selectedSports: string[];
  onSportsChange: (sports: string[]) => void;
};

export function PoiFilters({
  selected,
  onChange,
  disabled,
  error,
  pois,
  selectedSports,
  onSportsChange,
}: PoiFiltersProps) {
  function toggle(group: PoiGroup) {
    onChange(
      selected.includes(group) ? selected.filter((g) => g !== group) : [...selected, group]
    );
  }

  function toggleSport(label: string) {
    onSportsChange(
      selectedSports.includes(label)
        ? selectedSports.filter((s) => s !== label)
        : [...selectedSports, label]
    );
  }

  const sportChips = selected.includes("sport") ? sportsInZone(pois) : [];

  return (
    <div className="flex flex-col gap-3 border-t border-border px-4 py-4">
      <h2 className="text-sm font-semibold text-foreground">2 · Points d&apos;intérêt</h2>
      {disabled && (
        <p className="text-xs text-muted-foreground">
          Calculez d&apos;abord la zone commune avec vos deux lieux de travail.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {POI_GROUPS_ORDER.map((group) => {
          const Icon = POI_GROUP_ICONS[group];
          const isSelected = selected.includes(group);
          return (
            <button
              key={group}
              type="button"
              aria-pressed={isSelected}
              disabled={disabled}
              onClick={() => toggle(group)}
              className={cn(
                "flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-sm transition-colors duration-150 focus-visible:ring-3 focus-visible:ring-ring/50 motion-reduce:transition-none disabled:cursor-not-allowed disabled:opacity-50",
                isSelected
                  ? "border-primary bg-primary/10 text-foreground"
                  : "border-border bg-background text-muted-foreground hover:bg-muted"
              )}
            >
              <Icon aria-hidden className="size-4" />
              {POI_GROUP_LABELS[group]}
            </button>
          );
        })}
      </div>
      {sportChips.length > 0 && (
        <div className="flex flex-wrap gap-2 pl-4">
          {sportChips.map((label) => {
            const isSelected = selectedSports.includes(label);
            return (
              <button
                key={label}
                type="button"
                aria-pressed={isSelected}
                onClick={() => toggleSport(label)}
                className={cn(
                  "flex min-h-9 cursor-pointer items-center rounded-lg border px-3 text-xs transition-colors duration-150 focus-visible:ring-3 focus-visible:ring-ring/50 motion-reduce:transition-none",
                  isSelected
                    ? "border-primary bg-primary/10 text-foreground"
                    : "border-border bg-background text-muted-foreground hover:bg-muted"
                )}
              >
                {label}
              </button>
            );
          })}
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
```

In `frontend/components/isochrone-app.tsx`, add the new state right after `const [poiError, setPoiError] = useState<string | null>(null);` (line 50):

```ts
  const [selectedSports, setSelectedSports] = useState<string[]>([]);
```

Add the `sportsInZone` import to the existing `@/lib/pois` import line (currently `import { nearestPoi, poiBbox, poisInZone } from "@/lib/pois";`):

```ts
import { nearestPoi, poiBbox, poisInZone, sportsInZone } from "@/lib/pois";
```

Add two new effects right after the POI-fetching effect (after the closing `}, [poiGroups, intersection]);` at line 148):

```ts
  useEffect(() => {
    if (poiGroups.includes("sport")) return;
    // Reset the sport sub-filter once the Sport group itself is unchecked; eslint-plugin-react-hooks v6 flags all state-setters in effect regardless of context.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSelectedSports([]);
  }, [poiGroups]);

  useEffect(() => {
    const available = sportsInZone(pois);
    // Drop any selected sport label that no longer exists among the loaded POIs
    // (e.g. the zone changed) so it can't silently reappear later if that label
    // resurfaces without the user re-picking it.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSelectedSports((prev) => {
      const pruned = prev.filter((s) => available.includes(s));
      return pruned.length === prev.length ? prev : pruned;
    });
  }, [pois]);
```

Update the `<PoiFilters>` call (lines 258-263):

```tsx
          <PoiFilters
            selected={poiGroups}
            onChange={setPoiGroups}
            disabled={!intersection}
            error={poiError}
            pois={pois}
            selectedSports={selectedSports}
            onSportsChange={setSelectedSports}
          />
```

In `frontend/components/onboarding-wizard.tsx`, update the `<PoiFilters>` call at line 152 (no sport selection during onboarding — no zone/POIs exist yet, so the sub-filter chip row never renders here regardless):

```tsx
          <PoiFilters
            selected={poiGroups}
            onChange={setPoiGroups}
            disabled={false}
            error={error}
            pois={[]}
            selectedSports={[]}
            onSportsChange={() => {}}
          />
```

- [ ] **Step 4: Run the full frontend suite and type-check**

Run: `cd frontend && npm test && npx tsc --noEmit`
Expected: PASS (still 31 tests; `tsc` reports no errors — this confirms both `isochrone-app.tsx` and `onboarding-wizard.tsx` compile against the new `PoiFiltersProps`).

- [ ] **Step 5: Manual verification**

Run: `cd frontend && npm run dev`, open the app, sign in, compute a common zone with at least one `sport.pitch` POI in it (Paris addresses work well given the seeded Île-de-France cache), tick "Sport". Confirm the sub-filter chip row appears below the main chips, showing distinct sport labels (or just "Autres sports" if none are tagged). Confirm clicking a chip narrows the map markers. Untick "Sport" and confirm the chip row disappears.

- [ ] **Step 6: Commit**

```bash
git add frontend/components/poi-filters.tsx frontend/components/isochrone-app.tsx frontend/components/onboarding-wizard.tsx
git commit -m "feat: add sport sub-filter chips to the POI filters panel"
```

---

### Task 6: Frontend — apply the sport filter to map markers and popups

**Files:**
- Modify: `frontend/components/map/isochrone-map.tsx`
- Modify: `frontend/components/isochrone-app.tsx:232-240` (`<IsochroneMap>` call)

**Interfaces:**
- Consumes: `filterBySport`, `sportLabel` from Task 4; `selectedSports` state from Task 5 (`isochrone-app.tsx`).
- Produces: nothing consumed by a later task — this is the last functional task.

No automated test for this step, same rationale as Task 5 (no existing test coverage for Leaflet marker/popup rendering in this codebase). Verify manually in the browser.

- [ ] **Step 1: Run the full frontend suite to confirm a clean baseline before touching these files**

Run: `cd frontend && npm test`
Expected: PASS (31 tests).

- [ ] **Step 2: Implement**

In `frontend/components/map/isochrone-map.tsx`, update the import line (currently `import { POI_GROUP_ICONS, POI_GROUP_LABELS, poiLabel } from "@/lib/pois";`):

```ts
import { filterBySport, POI_GROUP_ICONS, POI_GROUP_LABELS, poiLabel, sportLabel } from "@/lib/pois";
```

Add `selectedSports: string[];` to `IsochroneMapProps` (after `pois: Poi[];`):

```ts
type IsochroneMapProps = {
  work1: WorkResult | null;
  work2: WorkResult | null;
  intersection: PolygonFeature | null;
  housingMarkers: HousingMarker[];
  focus: { index: number; token: number } | null;
  pois: Poi[];
  selectedSports: string[];
  nearestSchools: (NearestPoi | null)[];
};
```

Destructure it in the component signature:

```tsx
export function IsochroneMap({
  work1,
  work2,
  intersection,
  housingMarkers,
  focus,
  pois,
  selectedSports,
  nearestSchools,
}: IsochroneMapProps) {
```

Replace the POI clustering effect (currently lines 166-186):

```tsx
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (poiClusterRef.current) {
      map.removeLayer(poiClusterRef.current);
      poiClusterRef.current = null;
    }
    const filtered = filterBySport(pois, selectedSports);
    if (filtered.length === 0) return;

    const cluster = L.markerClusterGroup();
    filtered.forEach((poi) => {
      const groupLabel = poi.group === "sport" ? sportLabel(poi) : POI_GROUP_LABELS[poi.group];
      L.marker([poi.lat, poi.lon], { icon: poiDivIcon(poi.group) })
        .bindPopup(
          `<strong>${escapeHtml(poiLabel(poi))}</strong><br>${escapeHtml(groupLabel)}`
        )
        .addTo(cluster);
    });
    cluster.addTo(map);
    poiClusterRef.current = cluster;
  }, [pois, selectedSports]);
```

In `frontend/components/isochrone-app.tsx`, add `selectedSports={selectedSports}` to the `<IsochroneMap>` call:

```tsx
      <IsochroneMap
        work1={work1}
        work2={work2}
        intersection={intersection}
        housingMarkers={housingMarkers}
        focus={focus}
        pois={pois}
        selectedSports={selectedSports}
        nearestSchools={nearestSchools}
      />
```

- [ ] **Step 3: Run the full frontend suite and type-check**

Run: `cd frontend && npm test && npx tsc --noEmit`
Expected: PASS, no errors.

- [ ] **Step 4: Manual verification**

With the dev server still running from Task 5 (or `npm run dev` again): tick "Sport", click a specific sport chip (e.g. "Tennis"), confirm only matching markers remain clustered on the map, and their popup shows the specific sport (e.g. "Tennis") instead of the generic "Lieu de sport" / "Sport". Click a POI from a different chip (e.g. "Autres sports") and confirm its popup still shows the right label. Untick the sport chip and confirm all Sport markers come back.

- [ ] **Step 5: Commit**

```bash
git add frontend/components/map/isochrone-map.tsx frontend/components/isochrone-app.tsx
git commit -m "feat: filter map markers and popups by the selected sport sub-filter"
```

---

### Task 7: Full regression check

**Files:** none (verification only).

**Interfaces:** none.

- [ ] **Step 1: Run the full backend suite**

Run: `cd backend && .venv/bin/pytest -v`
Expected: all tests PASS — 61 tests (57 baseline + 2 new in Task 1 + 1 new in Task 2 + 1 new in Task 3; Task 2 and Task 3 also each modify one pre-existing test in place, which doesn't change the count). Zero failures either way is what matters, not hitting this exact number.

- [ ] **Step 2: Run the full frontend suite**

Run: `cd frontend && npm test`
Expected: all tests PASS (31 baseline + the new `sportLabel`/`sportsInZone`/`filterBySport` tests from Task 4).

- [ ] **Step 3: Run a full Next.js build**

Run: `cd frontend && npm run build`
Expected: build succeeds with no type errors (this catches anything `tsc --noEmit` alone might miss, e.g. Next.js-specific static analysis).

- [ ] **Step 4: Commit (only if any of the above required fixes)**

If everything already passed with no changes needed, skip — there is nothing to commit. Otherwise:

```bash
git add -A
git commit -m "fix: address regressions found in full-suite check"
```
