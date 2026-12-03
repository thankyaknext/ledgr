import { expect, test } from "@playwright/test";
import { north, setLocation, signIn, SHOP } from "./helpers";

test("clock in succeeds inside the fence and fails with a distance message outside", async ({ page, context }) => {
  await signIn(page, "robert.katana"); // seeded as clocked out
  await page.goto("/clock");

  // Outside: 460 m south of the Lathe Bay centre, well past the Milling Bay too.
  await setLocation(context, north(-460).latitude, north(-460).longitude, 10);
  await page.getByRole("button", { name: "Clock in" }).click();
  await expect(page.locator("section[aria-labelledby=clock-heading]")).toContainText(/You are about \d+ m from (Lathe|Milling) Bay\. Move closer and try again\./);
  await expect(page.locator("#clock-heading")).toHaveText("Clocked out");

  // Poor accuracy is rejected even at the centre.
  await setLocation(context, SHOP.latitude, SHOP.longitude, 400);
  await page.getByRole("button", { name: "Clock in" }).click();
  await expect(page.locator("section[aria-labelledby=clock-heading]")).toContainText(/too imprecise/, { timeout: 25_000 });

  // Inside with good accuracy.
  await setLocation(context, north(15).latitude, north(15).longitude, 9);
  await page.getByRole("button", { name: "Clock in" }).click();
  await expect(page.locator("#clock-heading")).toHaveText("Clocked in");

  // And out again.
  await page.getByRole("button", { name: "Clock out" }).click();
  await expect(page.locator("#clock-heading")).toHaveText("Clocked out");
});

test("supervisor sees flagged entries in the review queue", async ({ page }) => {
  await signIn(page, "jeffrey.penalba");
  await page.goto("/review");
  await expect(page.getByRole("heading", { name: "Time review" })).toBeVisible();
  await expect(page.getByText("Too-perfect accuracy").first()).toBeVisible();
});

test("shop desktop without GPS can clock in once the shop connection is trusted", async ({ page, context }) => {
  await signIn(page, "robert.katana");
  // Desktop-style reading: right place, but ±500 m.
  await setLocation(context, SHOP.latitude, SHOP.longitude, 500);
  await page.goto("/clock");
  await page.getByRole("button", { name: "Clock in" }).click();
  const card = page.locator("section[aria-labelledby=clock-heading]");
  await expect(card).toContainText(/too imprecise/, { timeout: 25_000 });

  await page.goto("/admin/settings");
  await page.getByRole("button", { name: "Trust this connection" }).click();
  await expect(page.getByText("Trusted", { exact: true })).toBeVisible();

  await page.goto("/clock");
  await page.getByRole("button", { name: "Clock in" }).click();
  await expect(page.getByText(/Clocked in at Lathe Bay \(verified by shop network\)/)).toBeVisible({ timeout: 25_000 });
  await expect(page.locator("#clock-heading")).toHaveText("Clocked in");
});
