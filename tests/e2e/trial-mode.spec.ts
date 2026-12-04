import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

/**
 * Checklist-only trial mode. Runs only against a build made with
 * NEXT_PUBLIC_SHOPLEDGER_MODE=checklist (set E2E_MODE=checklist too):
 *   NEXT_PUBLIC_SHOPLEDGER_MODE=checklist npm run build && E2E_MODE=checklist npx playwright test trial-mode
 */
test.skip(process.env.E2E_MODE !== "checklist", "trial-mode build only");

test("trial mode: only the lathe checklist is on", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Email").fill("justin.brunner@csrmachine.test");
  await page.getByLabel("Password", { exact: true }).fill("fenix123");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/turning\/checklist$/);

  // Lathes is the first tab; the others are greyed out.
  const tabs = page.getByRole("navigation", { name: "Sections" }).getByRole("listitem");
  await expect(tabs.first()).toHaveText("Lathes");
  await expect(page.getByText("Pieces", { exact: true }).first()).toHaveAttribute("aria-disabled", "true");
  await expect(page.getByText("Tools & inserts", { exact: true })).toHaveAttribute("aria-disabled", "true");

  // Switched-off pages bounce back to the Lathes page.
  for (const path of ["/dashboard", "/saw", "/turning", "/orders", "/clock", "/turning/tools"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/turning\/checklist$/);
  }

  // Phone bottom bar: Lathes and Menu only.
  const bar = page.getByRole("navigation", { name: "Quick navigation" });
  await expect(bar.getByRole("link", { name: "Lathes" })).toBeVisible();
  await expect(bar.getByRole("link", { name: "Clock" })).toHaveCount(0);

  // Account still works (to change the temporary password).
  await page.goto("/account");
  await expect(page.getByRole("heading", { name: "Account" })).toBeVisible();

  // And the checklist itself works.
  await page.goto("/turning/checklist");
  await page.getByRole("link", { name: /L3: checklist not done/ }).click();
  await page.getByRole("button", { name: "Mark the rest OK" }).click();
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Sign off checklist" }).click();
  await expect(page.getByText("Checklist signed. Machine is ready to run.")).toBeVisible();
});

test("trial mode: signing in from a bookmarked switched-off page still lands on Lathes", async ({ page }) => {
  await page.goto("/orders");
  await expect(page).toHaveURL(/\/\?next=%2Forders/);
  await signIn(page, "jeffrey.penalba").catch(() => undefined);
  await expect(page).toHaveURL(/\/turning\/checklist$/);
});
