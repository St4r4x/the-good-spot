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

const street = shortAddress(RESOLVED_HOUSING);

const EMAIL = process.env.E2E_TEST_EMAIL;
const PASSWORD = process.env.E2E_TEST_PASSWORD;

test.skip(
  !EMAIL || !PASSWORD,
  "E2E_TEST_EMAIL/E2E_TEST_PASSWORD not set — see README's \"Tests e2e\" section for one-time setup"
);

// Wide enough for the list and the sheet to be side by side.
test.use({ viewport: { width: 1440, height: 900 } });

test("login, compute a shared zone, and test a candidate housing address", async ({ page }) => {
  await installApiMocks(page);

  await page.goto("/login");
  await page.getByLabel("Email").fill(EMAIL!);
  await page.getByLabel("Mot de passe", { exact: true }).fill(PASSWORD!);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page).toHaveURL(/\/app\/$/);

  // The saved search is computed on arrival, unless there is none yet: then its form is
  // the only thing to see.
  const project = page.getByRole("link", { name: "Notre projet" });
  const address1 = page.getByLabel("Lieu de travail 1");
  await expect(project.or(address1).first()).toBeVisible();
  await expect(page.getByText("Calcul de votre zone")).toHaveCount(0);
  if (!(await address1.isVisible())) {
    await project.click();
    await page.getByRole("link", { name: "Modifier : Nos trajets" }).click();
  }

  // Don't rely on the test account's saved travel modes (WorkplaceForm
  // hydrates `modes` from whatever Supabase has stored) — force
  // "Transports"-only here so the test is self-sufficient.
  const same = page.getByRole("button", { name: "Mêmes réglages pour vous deux" });
  if (await same.isVisible()) await same.click();
  const TRAVEL_MODE_NAMES = ["Transports", "Marche", "Vélo", "Voiture"];
  for (const name of TRAVEL_MODE_NAMES) {
    const button = page.getByRole("button", { name, exact: true });
    const isPressed = (await button.getAttribute("aria-pressed")) === "true";
    const shouldBePressed = name === "Transports";
    if (isPressed !== shouldBePressed) await button.click();
  }

  await address1.fill(ADDRESS_1);
  await page.getByLabel("Lieu de travail 2").fill(ADDRESS_2);
  await page.getByText("30 min", { exact: true }).click();

  // The zone is applied in one go, after the real Supabase `workplaces` upsert: once the
  // form gives way to the map and the list, the in-zone check has its zone.
  await page.getByRole("button", { name: "Calculer la zone" }).click();
  await expect(address1).toBeHidden();
  await project.click();
  await expect(page.getByText(shortAddress(RESOLVED_1))).toBeVisible();
  await expect(page.getByText(shortAddress(RESOLVED_2))).toBeVisible();

  await page.getByRole("link", { name: "Logements" }).click();
  const housings = page.getByRole("link", { name: street, exact: true });
  const countBefore = await housings.count();
  await page.getByLabel("Adresse de l'annonce").fill(HOUSING_ADDRESS);
  await page.getByRole("button", { name: "Tester", exact: true }).click();

  // Its sheet opens. The list next to it keeps its history between runs, so count from
  // what was there.
  const sheet = page.getByRole("region", { name: "Fiche du logement" });
  await expect(sheet.getByRole("heading", { name: street })).toBeVisible();
  await expect(sheet.getByText("Dans la zone")).toBeVisible();
  await expect(sheet).toContainText(/12 min.*18 min/);
  await expect(housings).toHaveCount(countBefore + 1);

  // Deleting must survive a reload (and leaves the test account clean).
  await sheet.getByRole("button", { name: "Supprimer ce logement" }).click();
  await sheet.getByRole("button", { name: "Supprimer", exact: true }).click();
  await expect(housings).toHaveCount(countBefore);
  await page.reload();
  await expect(project).toBeVisible();
  await expect(page.getByText("Calcul de votre zone")).toHaveCount(0);
  await expect(housings).toHaveCount(countBefore);
});
