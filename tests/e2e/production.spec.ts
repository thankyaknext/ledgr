import { expect, test } from "@playwright/test";
import { pickMachine, signIn } from "./helpers";

test("machinist logs a saw cut with raw stock dimensions in under 20 seconds", async ({ page }) => {
  await signIn(page, "justin.brunner");
  await page.goto("/saw");
  const started = Date.now();
  // Last job, machine and stock are pre-filled from the previous entry; pick a job explicitly anyway.
  // The last job is pre-filled; switch to another job with the search-as-you-type picker.
  await page.getByRole("button", { name: /^Job:/ }).click();
  await page.getByRole("combobox").fill("TOP");
  await page.getByRole("option", { name: /WO-1539 · M016328-01/ }).click();
  await page.getByRole("radio", { name: "Round bar" }).check({ force: true });
  await page.getByLabel(/^Diameter/).fill("6.75");
  await page.getByLabel(/^Length/).fill("25-1/4");
  await page.getByLabel(/Pieces cut/).fill("12");
  await page.getByRole("button", { name: /Log 12 pieces/ }).click();
  await expect(page.getByText("Logged 12 pieces.")).toBeVisible();
  expect(Date.now() - started).toBeLessThan(20_000);
  await expect(page.getByRole("table")).toContainText("Ø6.75 in × 25.25 in");
});

test("machinist logs OP1 pieces and the OP1 counter goes up", async ({ page }) => {
  await signIn(page, "justin.brunner");
  await page.goto("/turning");
  await expect(page.getByRole("button", { name: /Job: WO-1539 · M016328-01/ })).toBeVisible();
  await pickMachine(page, "L1"); // checked today in the seed
  const op1 = page.getByRole("radio", { name: /OP1/ });
  await op1.check({ force: true });
  const before = Number(/(\d+) \/ 100 done/.exec((await page.locator("label").filter({ has: op1 }).textContent()) ?? "")?.[1]);
  await page.getByLabel(/^Pieces/).fill("7");
  await page.getByRole("button", { name: /Log 7 pieces/ }).click();
  await expect(page.getByText("Logged 7 pieces.")).toBeVisible();
  await expect(page.locator("label").filter({ has: op1 })).toContainText(`${before + 7} / 100 done`);
});

test("out-of-tolerance measurement needs a note and is flagged red", async ({ page }) => {
  await signIn(page, "justin.brunner");
  await page.goto("/turning/inspection/new?type=tight_tolerance");
  await expect(page.getByLabel(/Bore ID/)).toBeVisible();
  await page.getByLabel(/Bore ID/).fill("2.8300");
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
  await signIn(page, "justin.brunner");
  await page.goto("/turning/setups/new");
  await expect(page.getByText(/Last setup used for M016328-01/)).toBeVisible();
  await page.getByRole("button", { name: "Reuse this setup" }).click();
  await expect(page).toHaveURL(/\/turning\/setups\/[0-9a-f-]{36}/);
  await expect(page.getByLabel("Program")).toHaveValue(/^O15(39|40)$/);
});

test("a lathe can't run until its daily checklist is signed off", async ({ page, browser }) => {
  await signIn(page, "justin.brunner");
  await page.goto("/turning");
  await pickMachine(page, "L2"); // not checked yet today
  await expect(page.getByText(/L2 hasn.t had today.s daily checklist/)).toBeVisible();
  await expect(page.locator("main form button[type=submit]").first()).toBeDisabled();

  // Operator does the checklist and reports a problem.
  await expect(async () => {
    await page.getByRole("link", { name: "Do the checklist" }).click();
    await page.waitForURL(/\/turning\/checklist\/[0-9a-f-]{36}/, { timeout: 3_000 });
  }).toPass({ timeout: 15_000 });
  await expect(page.getByRole("heading", { name: "L2 · daily check" })).toBeVisible();
  const sign = page.getByRole("button", { name: "Sign off checklist" });
  await page.getByRole("radio", { name: "Topped up" }).first().check({ force: true });
  await page.locator("fieldset").filter({ hasText: "Conveyor working" }).getByRole("radio", { name: "Problem" }).check({ force: true });
  await page.getByRole("button", { name: "Mark the rest OK" }).click();
  await page.getByRole("checkbox").check();
  await expect(sign).toBeDisabled(); // a problem needs a note
  await page.getByLabel(/Describe the problem/).fill("Conveyor stops in reverse");
  await sign.click();
  await expect(page.getByText(/blocked until a supervisor clears the problem/)).toBeVisible();

  // Blocked on the pieces screen.
  await page.goto("/turning");
  await pickMachine(page, "L2");
  await expect(page.getByText(/L2 has a problem reported on today.s checklist/)).toBeVisible();
  await expect(page.locator("main form button[type=submit]").first()).toBeDisabled();

  // Supervisor clears it with a note.
  const supCtx = await browser.newContext();
  const sup = await supCtx.newPage();
  await signIn(sup, "jeffrey.penalba");
  await sup.goto("/turning/checklist");
  await sup.getByRole("button", { name: "Clear to run" }).click();
  await sup.getByLabel("What was done?").fill("Reset conveyor overload, tested both directions");
  await sup.getByRole("dialog").getByRole("button", { name: "Clear to run" }).click();
  await expect(sup.getByText("Cleared. The lathe can run.")).toBeVisible();
  await supCtx.close();

  // Now the operator can run it.
  await page.reload();
  await pickMachine(page, "L2");
  await page.getByRole("radio", { name: /OP2/ }).check({ force: true });
  await page.getByLabel(/^Pieces/).fill("3");
  await page.getByRole("button", { name: /Log 3 pieces/ }).click();
  await expect(page.getByText("Logged 3 pieces.")).toBeVisible();
});

test("lathe board: an operator marks a lathe crashed, only a supervisor returns it", async ({ page, browser }) => {
  await signIn(page, "justin.brunner");
  await page.goto("/turning/checklist");
  await expect(page.getByLabel("L21 status")).toBeVisible();
  await page.getByLabel("L5 status").selectOption("crashed");
  await page.getByLabel("What happened?").fill("Tool hit the chuck jaws, X axis alarm");
  await page.getByRole("button", { name: "Mark as crashed" }).click();
  await expect(page.getByText("L5: Marked as crashed.")).toBeVisible();
  await expect(page.getByLabel("L5 status").locator("option[value=active]")).toBeDisabled();

  await page.goto("/turning");
  await pickMachine(page, "L5");
  await expect(page.getByText(/L5 is marked/)).toBeVisible();
  await expect(page.locator("main form button[type=submit]").first()).toBeDisabled();

  const supCtx = await browser.newContext();
  const sup = await supCtx.newPage();
  await signIn(sup, "jeffrey.penalba");
  await sup.goto("/turning/checklist");
  await sup.getByLabel("L5 status").selectOption("active");
  await sup.getByLabel(/Note/).fill("Jaws replaced, test cut OK");
  await sup.getByRole("button", { name: "Set to Available" }).click();
  await expect(sup.getByText("L5: Back to available.")).toBeVisible();
  await supCtx.close();
});
