// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { currentView, go, goUp, parentOf, parseView, viewHash, type View } from "./view";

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
    ]);
    expect(views.map(viewHash).map(parseView)).toEqual(views);
  });

  it("shows the map for anything else, and leaves out what it does not know", () => {
    expect(["", "#", "#access_token=x"].map(parseView)).toEqual(Array(3).fill({ space: "map" }));
    expect(parseView("#logements/h1/piscine")).toEqual({ space: "homes", home: "h1" });
    expect(parseView("#projet/piscine")).toEqual({ space: "project" });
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
    expect(up("#carte/h1")).toBe("#carte");
    expect(up("#projet/aides")).toBe("#projet");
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
    const isBack = back();
    goUp();
    await isBack;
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

  it("does not add the same screen twice", () => {
    go({ space: "project" });
    const length = window.history.length;
    go({ space: "project" });
    expect(window.history.length).toBe(length);
    expect(currentView()).toEqual({ space: "project" });
  });
});
