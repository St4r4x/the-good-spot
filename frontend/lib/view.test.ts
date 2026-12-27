// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { currentView, go, goBackTo, goInPlaceOf, goUp, leaveSheet, parentOf, parseView, viewHash, type View } from "./view";

describe("viewHash", () => {
  it("goes both ways", () => {
    const views: View[] = [
      { space: "map" },
      { space: "map", home: "h1" },
      { space: "homes" },
      { space: "homes", home: "h1" },
      { space: "homes", home: "h1", topic: "prix" },
      { space: "test" },
      { space: "project" },
      { space: "project", page: "aides" },
      { space: "homes", home: "h1", topic: "aides", step: "revenus" },
      { space: "project", page: "aides", step: "personnes" },
      { space: "test", isPlacing: true },
      { space: "homes", home: "h1", isPlacing: true },
    ];
    expect(views.map(viewHash)).toEqual([
      "#carte",
      "#carte/h1",
      "#logements",
      "#logements/h1",
      "#logements/h1/prix",
      "#tester",
      "#projet",
      "#projet/aides",
      "#logements/h1/aides/revenus",
      "#projet/aides/personnes",
      "#tester/adresse",
      "#logements/h1/adresse",
    ]);
    expect(views.map(viewHash).map(parseView)).toEqual(views);
  });

  it("shows the map for anything else, and leaves out what it does not know", () => {
    expect(["", "#", "#access_token=x"].map(parseView)).toEqual(Array(3).fill({ space: "map" }));
    expect(parseView("#logements/h1/piscine")).toEqual({ space: "homes", home: "h1" });
    expect(parseView("#projet/piscine")).toEqual({ space: "project" });
    expect(parseView("#projet/trajets/revenus")).toEqual({ space: "project", page: "trajets" });
    expect(parseView("#logements/h1/prix/revenus")).toEqual({ space: "homes", home: "h1", topic: "prix" });
  });
});

describe("parentOf", () => {
  it("goes up one screen at a time", () => {
    const up = (hash: string) => {
      const parent = parentOf(parseView(hash));
      return parent && viewHash(parent);
    };
    expect(up("#logements/h1/prix")).toBe("#logements/h1");
    expect(up("#logements/h1")).toBe("#logements");
    expect(up("#tester")).toBe("#logements");
    expect(up("#tester/adresse")).toBe("#tester");
    expect(up("#logements/h1/adresse")).toBe("#logements/h1");
    expect(up("#carte/h1")).toBe("#carte");
    expect(up("#projet/aides")).toBe("#projet");
    expect(up("#projet/aides/revenus")).toBe("#projet/aides");
    expect(up("#logements/h1/aides/revenus")).toBe("#logements/h1/aides/reponses");
    expect(up("#logements/h1/aides/reponses")).toBe("#logements/h1/aides");
    expect(["#carte", "#logements", "#projet"].map(up)).toEqual([null, null, null]);
  });
});

describe("go", () => {
  beforeEach(() => window.history.replaceState(null, "", "/app/"));
  const back = () =>
    new Promise<void>((resolve) => {
      window.addEventListener("popstate", () => resolve(), { once: true });
    });

  it("comes back to where a screen was opened from, without adding to the history", async () => {
    go({ space: "homes" });
    go({ space: "homes", home: "h1" });
    const length = window.history.length;
    await goUp();
    expect(window.location.hash).toBe("#logements");
    expect(window.history.length).toBe(length);
  });

  it("goes up even when the screen was opened from elsewhere", () => {
    go({ space: "map", home: "h1" });
    go({ space: "homes", home: "h1" });
    const length = window.history.length;
    goUp();
    // In place of the sheet: the map is still what comes before.
    expect(window.location.hash).toBe("#logements");
    expect(window.history.length).toBe(length);
  });

  it("leaves a sheet for the map when it was opened from there, for the list otherwise", async () => {
    go({ space: "map", home: "h1" });
    go({ space: "homes", home: "h1" });
    go({ space: "homes", home: "h1", topic: "prix" });
    let isBack = back();
    goUp();
    await isBack;
    isBack = back();
    leaveSheet();
    await isBack;
    expect(window.location.hash).toBe("#carte/h1");
    go({ space: "project" });
    go({ space: "homes", home: "h1" });
    leaveSheet();
    expect(window.location.hash).toBe("#logements");
  });

  it("leaves several screens at once, for the one they were reached through", async () => {
    go({ space: "homes", home: "h1" });
    go({ space: "homes", home: "h1", topic: "aides" });
    go({ space: "homes", home: "h1", topic: "aides", step: "proprietaires" });
    go({ space: "homes", home: "h1", topic: "aides", step: "revenus" });
    const isBack = back();
    goBackTo({ space: "homes", home: "h1" });
    await isBack;
    expect(window.location.hash).toBe("#logements/h1");
    // Unknown to the history: in place of this one.
    const length = window.history.length;
    goBackTo({ space: "project" });
    expect(window.location.hash).toBe("#projet");
    expect(window.history.length).toBe(length);
  });

  it("takes the place of several screens, so that Back does not go through them", async () => {
    go({ space: "homes" });
    go({ space: "test" });
    go({ space: "test", isPlacing: true });
    const seen: string[] = [];
    const see = () => seen.push(window.location.hash);
    window.addEventListener("popstate", see);
    const isBack = back();
    goInPlaceOf({ space: "test" }, { space: "homes", home: "h1" });
    await isBack;
    window.removeEventListener("popstate", see);
    expect(seen).toEqual(["#logements/h1"]);
    await goUp();
    expect(window.location.hash).toBe("#logements");
    // Opened from elsewhere: only this one is left.
    go({ space: "test", isPlacing: true });
    const length = window.history.length;
    goInPlaceOf({ space: "test" }, { space: "homes", home: "h1" });
    expect(window.location.hash).toBe("#logements/h1");
    expect(window.history.length).toBe(length);
  });

  it("does not add the same screen twice", () => {
    go({ space: "project" });
    const length = window.history.length;
    go({ space: "project" });
    expect(window.history.length).toBe(length);
    expect(currentView()).toEqual({ space: "project" });
  });
});
