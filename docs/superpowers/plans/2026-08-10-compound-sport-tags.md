# Compound OSM Sport Tag Handling Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the POI sport sub-filter correctly handle OSM's compound `sport=a;b;c` tag convention, so a multi-use pitch (e.g. `sport=soccer;basketball`) contributes to every recognized sport's chip instead of collapsing entirely into "Autres sports".

**Architecture:** One new pure function (`sportLabels`) that splits and maps a POI's raw `sport` tag into a deduplicated array of French labels. The three existing functions that currently treat a POI's sport as a single label (`sportLabel`, `sportsInZone`, `filterBySport`) are rewritten in terms of it. No other file changes — every consumer (map popup, filter chips, app state) depends only on these three functions' existing signatures, which are unchanged.

**Tech Stack:** TypeScript, Vitest. No new dependencies.

## Global Constraints

- Spec: `docs/superpowers/specs/2026-08-10-compound-sport-tags-design.md` — read it before starting if anything below is ambiguous.
- A POI's label set includes "Autres sports" whenever **at least one** segment of its `sport` tag is unrecognized — not only when *all* segments are unrecognized. `sport=tennis;xyz` → `["Tennis", "Autres sports"]`, both chips apply.
- An absent `sport` tag is equivalent to a single unrecognized segment: `["Autres sports"]`.
- Empty segments from a stray semicolon (`"tennis;"` → `["tennis", ""]` after split) must be filtered out before mapping — they must never contribute a phantom "Autres sports".
- Duplicate resulting labels must be deduplicated (e.g. `"soccer;soccer"` → `["Foot"]`, not `["Foot", "Foot"]`).
- The map popup shows multiple recognized labels comma-joined: `"Foot, Basket"`.
- No backend changes. No new network calls. No new marker icons. No changes to `isochrone-map.tsx`, `poi-filters.tsx`, or `isochrone-app.tsx` — this fix is entirely contained in `frontend/lib/pois.ts`.

---

### Task 1: Add `sportLabels`, the segment-splitting pure function

**Files:**
- Modify: `frontend/lib/pois.ts` (insert after `const OTHER_SPORTS_LABEL = "Autres sports";` at line 73, before the existing `sportLabel` function)
- Test: `frontend/lib/pois.test.ts`

**Interfaces:**
- Consumes: nothing new (uses the existing `SPORT_LABELS` map and `OTHER_SPORTS_LABEL` constant already in the file).
- Produces: `sportLabels(poi: Poi): string[]` — always returns a non-empty array, deduplicated, order matching the order segments first resolve to a distinct label. Task 2 rewrites `sportLabel`, `sportsInZone`, and `filterBySport` to call this instead of doing their own single-label lookup.

- [ ] **Step 1: Write the failing tests**

In `frontend/lib/pois.test.ts`, add `sportLabels` to the import line (currently `import { filterBySport, nearestPoi, poiBbox, poiLabel, poisInZone, sportLabel, sportsInZone } from "./pois";`):

```ts
import { filterBySport, nearestPoi, poiBbox, poiLabel, poisInZone, sportLabel, sportLabels, sportsInZone } from "./pois";
```

Add this new `describe` block right after the existing `describe("poiLabel", ...)` block (before `describe("sportLabel", ...)`):

```ts
describe("sportLabels", () => {
  const poi = (over: Partial<Poi>): Poi => ({
    lat: 0,
    lon: 0,
    name: null,
    group: "sport",
    sport: null,
    ...over,
  });

  it("returns a single label for a simple recognized tag", () => {
    expect(sportLabels(poi({ sport: "tennis" }))).toEqual(["Tennis"]);
  });

  it("splits a compound tag into all recognized labels, preserving order", () => {
    expect(sportLabels(poi({ sport: "soccer;basketball" }))).toEqual(["Foot", "Basket"]);
  });

  it("deduplicates repeated labels from a compound tag", () => {
    expect(sportLabels(poi({ sport: "soccer;soccer" }))).toEqual(["Foot"]);
  });

  it('includes "Autres sports" alongside recognized labels for a mixed compound tag', () => {
    expect(sportLabels(poi({ sport: "tennis;xyz" }))).toEqual(["Tennis", "Autres sports"]);
  });

  it('collapses an all-unrecognized compound tag to a single "Autres sports" entry', () => {
    expect(sportLabels(poi({ sport: "xyz;abc" }))).toEqual(["Autres sports"]);
  });

  it('returns ["Autres sports"] when the tag is absent', () => {
    expect(sportLabels(poi({ sport: null }))).toEqual(["Autres sports"]);
  });

  it('ignores a stray trailing semicolon instead of adding a phantom "Autres sports"', () => {
    expect(sportLabels(poi({ sport: "tennis;" }))).toEqual(["Tennis"]);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd frontend && npx vitest run lib/pois.test.ts -t sportLabels`
Expected: FAIL — `sportLabels` is not exported by `./pois` yet (TypeScript/import error breaks the whole file's test run, so you'll see a collection error rather than individual test failures — that's expected at this stage).

- [ ] **Step 3: Write minimal implementation**

In `frontend/lib/pois.ts`, insert after line 73 (`const OTHER_SPORTS_LABEL = "Autres sports";`) and before the existing `sportLabel` function:

```ts
export function sportLabels(poi: Poi): string[] {
  const segments = (poi.sport ?? "")
    .split(";")
    .map((s) => s.trim())
    .filter(Boolean);
  if (segments.length === 0) return [OTHER_SPORTS_LABEL];
  return [...new Set(segments.map((s) => SPORT_LABELS[s] ?? OTHER_SPORTS_LABEL))];
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd frontend && npx vitest run lib/pois.test.ts -t sportLabels`
Expected: PASS (7 tests).

- [ ] **Step 5: Commit**

```bash
git add frontend/lib/pois.ts frontend/lib/pois.test.ts
git commit -m "feat: add sportLabels to split compound OSM sport tags"
```

---

### Task 2: Rewrite `sportLabel`, `sportsInZone`, `filterBySport` in terms of `sportLabels`

**Files:**
- Modify: `frontend/lib/pois.ts:75-95` (the three existing functions, unchanged signatures)
- Test: `frontend/lib/pois.test.ts`

**Interfaces:**
- Consumes: `sportLabels(poi: Poi): string[]` from Task 1.
- Produces: nothing new — `sportLabel(poi: Poi): string`, `sportsInZone(pois: Poi[]): string[]`, and `filterBySport(pois: Poi[], selectedSports: string[]): Poi[]` keep their exact existing signatures. No other file is affected: `isochrone-map.tsx`, `poi-filters.tsx`, and `isochrone-app.tsx` call these three functions by name only and need no changes.

- [ ] **Step 1: Write the failing tests**

In `frontend/lib/pois.test.ts`, add this test to the existing `describe("sportLabel", ...)` block (after the existing `it("uses the group's default label for POIs outside the Sport group", ...)` test):

```ts
  it("joins multiple recognized labels with a comma for a compound tag", () => {
    expect(sportLabel(poi({ sport: "soccer;basketball" }))).toBe("Foot, Basket");
  });
```

Add this test to the existing `describe("sportsInZone", ...)` block:

```ts
  it("lets a compound-tagged POI contribute to every matching chip", () => {
    const pois = [poi({ sport: "soccer;basketball" })];
    expect(sportsInZone(pois)).toEqual(["Basket", "Foot"]);
  });
```

Add these two tests to the existing `describe("filterBySport", ...)` block:

```ts
  it("keeps a compound-tagged POI when any one of its sports is selected", () => {
    const compound = sportPoi({ sport: "soccer;basketball" });
    expect(filterBySport([compound, educationPoi], ["Basket"])).toEqual([
      compound,
      educationPoi,
    ]);
  });

  it('keeps a mixed recognized/unrecognized POI when "Autres sports" is selected', () => {
    const mixed = sportPoi({ sport: "tennis;xyz" });
    expect(filterBySport([mixed], ["Autres sports"])).toEqual([mixed]);
  });
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd frontend && npx vitest run lib/pois.test.ts`
Expected: the 4 new tests FAIL (e.g. `sportLabel(poi({ sport: "soccer;basketball" }))` currently returns `"Autres sports"`, not `"Foot, Basket"`, since the old implementation does a direct `SPORT_LABELS["soccer;basketball"]` lookup that misses). All other tests in the file still PASS (nothing else has changed yet).

- [ ] **Step 3: Write minimal implementation**

In `frontend/lib/pois.ts`, replace the three functions (currently lines 75-95):

```ts
export function sportLabel(poi: Poi): string {
  if (poi.group !== "sport") return poiLabel(poi);
  return sportLabels(poi).join(", ");
}

export function sportsInZone(pois: Poi[]): string[] {
  const labels = new Set(
    pois.filter((p) => p.group === "sport").flatMap((p) => sportLabels(p))
  );
  const sorted = [...labels]
    .filter((l) => l !== OTHER_SPORTS_LABEL)
    .sort((a, b) => a.localeCompare(b));
  return labels.has(OTHER_SPORTS_LABEL) ? [...sorted, OTHER_SPORTS_LABEL] : sorted;
}

export function filterBySport(pois: Poi[], selectedSports: string[]): Poi[] {
  if (selectedSports.length === 0) return pois;
  return pois.filter(
    (p) => p.group !== "sport" || sportLabels(p).some((l) => selectedSports.includes(l))
  );
}
```

Note: `sportLabel` is referenced inside `poiLabel`'s caller chain only indirectly (it calls `poiLabel`, not the other way around) — no circular reference concern. `poiLabel` itself (further down the file) is untouched.

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd frontend && npx vitest run lib/pois.test.ts`
Expected: PASS — all tests in the file, including the pre-existing ones (the simple single-tag cases produce identical output through the new code path: `sportLabels(poi({sport:"tennis"}))` → `["Tennis"]` → `.join(", ")` → `"Tennis"`, same as before).

- [ ] **Step 5: Commit**

```bash
git add frontend/lib/pois.ts frontend/lib/pois.test.ts
git commit -m "fix: handle compound OSM sport tags in label, zone, and filter logic"
```

---

### Task 3: Full regression check

**Files:** none (verification only).

**Interfaces:** none.

- [ ] **Step 1: Run the full frontend suite**

Run: `cd frontend && npm test`
Expected: all tests PASS (39 baseline + 11 new from Tasks 1-2 = 50).

- [ ] **Step 2: Type-check and build**

Run: `cd frontend && npx tsc --noEmit && npm run build`
Expected: both succeed with no errors (this fix touches no component files, so this mainly confirms nothing else regressed).

- [ ] **Step 3: Run the backend suite (unaffected, but confirm)**

Run: `cd backend && .venv/bin/pytest -q` (the venv is already set up in this worktree with `requirements.txt`/`requirements-dev.txt` installed — baseline confirmed at 61 passed)
Expected: all tests PASS — this fix doesn't touch the backend at all, so this just confirms nothing is broken.

- [ ] **Step 4: Commit (only if any of the above required fixes)**

If everything already passed with no changes needed, skip — there is nothing to commit. Otherwise:

```bash
git add -A
git commit -m "fix: address regressions found in full-suite check"
```
