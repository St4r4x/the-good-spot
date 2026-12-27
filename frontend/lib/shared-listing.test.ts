// @vitest-environment jsdom
import { beforeEach, expect, it } from "vitest";
import { receiveShared, takeShared } from "./shared-listing";

const open = (url: string) => window.history.replaceState(null, "", url);

beforeEach(() => sessionStorage.clear());

it("keeps what another app shared until it is tested", () => {
  open("/app/?title=Appartement&text=Voir%20https%3A%2F%2Fa.fr%2F1&autre=x");
  expect(receiveShared()).toBe(true);
  expect(window.location.search).toBe("");
  // After signing in, the page opens again without it in its address.
  open("/app/");
  expect(receiveShared()).toBe(true);
  expect(takeShared()).toBe("Appartement Voir https://a.fr/1");
  expect(takeShared()).toBeNull();
  expect(receiveShared()).toBe(false);
});

it("leaves the other addresses alone", () => {
  open("/app/?code=abc#logements");
  expect(receiveShared()).toBe(false);
  expect(window.location.search).toBe("?code=abc");
});
