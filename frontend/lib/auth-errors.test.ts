import { expect, it } from "vitest";
import { authErrorMessage, hasAuthError } from "./auth-errors";

it("translates known errors and never shows the original message", () => {
  expect(authErrorMessage({ code: "invalid_credentials" })).toBe("Email ou mot de passe incorrect.");
  const unknown = { code: "new_code", message: "Database is down" };
  expect(authErrorMessage(unknown)).toMatch(/^Une erreur est survenue/);
});

it("recognises a refused email link", () => {
  expect(hasAuthError("https://x.fr/reset-password#error=access_denied&error_code=otp_expired")).toBe(true);
  expect(hasAuthError("https://x.fr/reset-password?error=access_denied")).toBe(true);
  expect(hasAuthError("https://x.fr/reset-password#access_token=a&type=recovery")).toBe(false);
});
