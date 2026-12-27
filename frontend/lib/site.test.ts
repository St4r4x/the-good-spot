import { afterEach, beforeEach, expect, it, vi } from "vitest";

beforeEach(() => vi.resetModules());
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("serves the site from the root by default", async () => {
  const { BASE_PATH, asset } = await import("./site");
  expect(BASE_PATH).toBe("");
  expect(asset("/og.jpg")).toBe("/og.jpg");
});

it("follows the subfolder of GitHub Pages, with or without a final slash", async () => {
  for (const url of ["https://x.github.io/the-good-spot", "https://x.github.io/the-good-spot/"]) {
    vi.resetModules();
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", url);
    const { BASE_PATH, asset } = await import("./site");
    expect(BASE_PATH).toBe("/the-good-spot");
    expect(asset("/og.jpg")).toBe("/the-good-spot/og.jpg");
  }
});

it("brings people back to the site they came from", async () => {
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://x.github.io/the-good-spot");
  vi.stubGlobal("window", { location: { origin: "http://localhost:4000" } });
  const { pageUrl } = await import("./site");
  expect(pageUrl("/app/")).toBe("http://localhost:4000/the-good-spot/app/");
});

it("installs as an app that opens on the map", async () => {
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://x.github.io/the-good-spot");
  const { default: manifest } = await import("@/app/manifest");
  const { start_url, scope, display, icons } = manifest();
  expect([start_url, scope, display]).toEqual([
    "/the-good-spot/app/",
    "/the-good-spot/",
    "standalone",
  ]);
  // Android crops the maskable one, and needs both sizes to offer the installation.
  expect(icons?.map(({ sizes, purpose }) => [sizes, purpose])).toEqual([
    ["any", "any"],
    ["192x192", "any"],
    ["512x512", "any"],
    ["512x512", "maskable"],
  ]);
  for (const { src } of icons ?? []) expect(src).toMatch(/^\/the-good-spot\/icon/);
  expect(manifest().share_target).toEqual({
    action: "/the-good-spot/app/",
    method: "GET",
    params: { title: "title", text: "text", url: "url" },
  });
});
