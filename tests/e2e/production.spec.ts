import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

test("operator logs a cut with raw stock dimensions in under 20 seconds", async ({ page }) => {
  await signIn(page, "cutter");
  await page.goto("/cutter");
  const started = Date.now();
  // Last job, machine and stock are pre-filled from the previous entry; pick a job explicitly anyway.
  // The last job is pre-filled; switch to another job with the search-as-you-type picker.
  await page.getByRole("button", { name: /^Job:/ }).click();
  await page.getByRole("combobox").fill("VS-220");
  await page.getByRole("option", { name: /WO-24055 · VS-220/ }).click();
  await page.getByRole("radio", { name: "Round bar" }).check({ force: true });
  await page.getByLabel(/^Diameter/).fill("0.875");
  await page.getByLabel(/^Length/).fill("9-1/2");
  await page.getByLabel(/Pieces cut/).fill("12");
  await page.getByRole("button", { name: /Log 12 pieces/ }).click();
  await expect(page.getByText("Logged 12 pieces.")).toBeVisible();
  expect(Date.now() - started).toBeLessThan(20_000);
  await expect(page.getByRole("table")).toContainText("Ø0.875 in × 9.5 in");
});

test("operator logs turning pieces against a setup", async ({ page }) => {
  await signIn(page, "turner");
  await page.goto("/turning");
  await expect(page.getByRole("button", { name: /Job: WO-24051 · HP-1180/ })).toBeVisible();
  await page.getByLabel(/^Pieces/).fill("7");
  await page.getByRole("button", { name: /Log 7 pieces/ }).click();
  await expect(page.getByText("Logged 7 pieces.")).toBeVisible();
});

test("out-of-tolerance measurement needs a note and is flagged red", async ({ page }) => {
  await signIn(page, "turner");
  await page.goto("/turning/inspection/new?type=tight_tolerance");
  await expect(page.getByLabel(/Rod OD/)).toBeVisible();
  await page.getByLabel(/Rod OD/).fill("1.2490");
  await expect(page.getByText("Out of tolerance").first()).toBeVisible();
  await page.getByLabel(/Piece no/).fill("88");
  await page.getByRole("button", { name: "Save inspection" }).click();
  await expect(page.getByRole("alert").filter({ hasText: /needs? a note|Add a note/ }).first()).toBeVisible();
  await page.getByLabel(/What did you do about it/).fill("Offset T02 X -0.0005, re-measured next piece");
  await page.getByRole("button", { name: "Save inspection" }).click();
  await expect(page).toHaveURL(/\/turning\/inspection\/[0-9a-f-]{36}/);
  await expect(page.getByText("Needs supervisor")).toBeVisible();
});

test("setup reuse: one tap clones the last setup for the part", async ({ page }) => {
  await signIn(page, "turner");
  await page.goto("/turning/setups/new");
  await expect(page.getByText(/Last setup used for HP-1180/)).toBeVisible();
  await page.getByRole("button", { name: "Reuse this setup" }).click();
  await expect(page).toHaveURL(/\/turning\/setups\/[0-9a-f-]{36}/);
  await expect(page.getByLabel("Program")).toHaveValue("O1180");
});
