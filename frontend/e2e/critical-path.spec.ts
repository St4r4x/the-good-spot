import { expect, test } from "@playwright/test";
import { shortAddress } from "../lib/address";
import {
  ADDRESS_1,
  ADDRESS_2,
  HOUSING_ADDRESS,
  RESOLVED_1,
  RESOLVED_2,
  RESOLVED_HOUSING,
  installApiMocks,
} from "./mocks";

const EMAIL = process.env.E2E_TEST_EMAIL;
const PASSWORD = process.env.E2E_TEST_PASSWORD;

test.skip(
  !EMAIL || !PASSWORD,
  "E2E_TEST_EMAIL/E2E_TEST_PASSWORD not set — see README's \"Tests e2e\" section for one-time setup"
);

test("login, compute a shared zone, and test a candidate housing address", async ({ page }) => {
  await installApiMocks(page);

  await page.goto("/login");
  await page.getByLabel("Email").fill(EMAIL!);
  await page.getByLabel("Mot de passe", { exact: true }).fill(PASSWORD!);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page).toHaveURL(/\/app\/$/);

  // The saved search is computed on arrival, and its form is folded away. When
  // that fails (e.g. an address was removed), the form is already open.
  const edit = page.getByRole("button", { name: "Modifier" });
  const address1 = page.getByLabel("Lieu de travail 1");
  await expect(edit.or(address1)).toBeVisible();
  await expect(page.getByText("Calcul de votre zone")).toHaveCount(0);
  if (await edit.isVisible()) await edit.click();

  // Don't rely on the test account's saved travel modes (WorkplaceForm
  // hydrates `modes` from whatever Supabase has stored) — force
  // "Transports"-only here so the test is self-sufficient.
  await page.getByLabel("Réglages différents pour chacun").uncheck();
  const TRAVEL_MODE_NAMES = ["Transports", "Marche", "Vélo", "Voiture"];
  for (const name of TRAVEL_MODE_NAMES) {
    const button = page.getByRole("button", { name, exact: true });
    const isPressed = (await button.getAttribute("aria-pressed")) === "true";
    const shouldBePressed = name === "Transports";
    if (isPressed !== shouldBePressed) await button.click();
  }

  await address1.fill(ADDRESS_1);
  await page.getByLabel("Lieu de travail 2").fill(ADDRESS_2);
  await page.getByLabel("Temps de trajet max").fill("30");

  // handleWorkplaceSubmit applies the zone in one go, after the real Supabase
  // `workplaces` upsert: once the form gives way to the summary, HousingForm is
  // shown and the in-zone check has its zone.
  await page.getByRole("button", { name: "Calculer la zone" }).click();

  await expect(edit).toBeVisible();
  await expect(page.getByText(shortAddress(RESOLVED_1))).toBeVisible();
  await expect(page.getByText(shortAddress(RESOLVED_2))).toBeVisible();

  const housings = page.getByRole("listitem").filter({ hasText: RESOLVED_HOUSING });
  const countBefore = await housings.count();
  await page.getByLabel("Tester un logement").fill(HOUSING_ADDRESS);
  await page.getByRole("button", { name: "Tester", exact: true }).click();

  // The account keeps its history between runs, so count from what was there.
  await expect(housings).toHaveCount(countBefore + 1);
  const tested = housings.last();
  await expect(tested).toBeInViewport();
  await expect(tested.getByText("Dans la zone")).toBeVisible();
  await expect(tested).toContainText(/12 min.*18 min/);

  // Deleting must survive a reload (and leaves the test account clean).
  await tested.getByRole("button", { name: `Ouvrir la fiche de ${RESOLVED_HOUSING}` }).click();
  await tested.getByRole("button", { name: `Supprimer ${RESOLVED_HOUSING}` }).click();
  await expect(housings).toHaveCount(countBefore);
  await page.reload();
  await expect(edit).toBeVisible();
  await expect(housings).toHaveCount(countBefore);
});
