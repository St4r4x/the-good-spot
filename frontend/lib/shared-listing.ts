import { attempt } from "./attempt";

const KEY = "shared-listing";
// As named in app/manifest.ts. Where the link is depends on what shares it.
const PARAMS = ["title", "text", "url"];

// Whether another app shared something with this one. It is kept until it is tested: they may
// have to sign in first, on another page.
export function receiveShared(): boolean {
  const params = new URLSearchParams(window.location.search);
  const text = PARAMS.flatMap((name) => params.get(name) ?? []).join(" ").trim();
  if (text) {
    attempt(() => sessionStorage.setItem(KEY, text), undefined);
    window.history.replaceState(window.history.state, "", window.location.pathname);
  }
  return attempt(() => sessionStorage.getItem(KEY) !== null, false);
}

export function takeShared(): string | null {
  return attempt(() => {
    const text = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    return text;
  }, null);
}
