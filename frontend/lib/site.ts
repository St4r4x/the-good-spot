// Where people reach the site, which can be a subfolder, as on GitHub Pages.
export const SITE_URL = new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000");
export const BASE_PATH = SITE_URL.pathname.replace(/\/$/, "");

// Address of a file of public/. Next.js only adds the subfolder to its own links.
export function asset(path: string): string {
  return BASE_PATH + path;
}

// Full address of a page, for the services that send people back here.
export function pageUrl(path: string): string {
  return window.location.origin + BASE_PATH + path;
}
