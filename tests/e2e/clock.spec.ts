import { expect, test } from "@playwright/test";
import { north, setLocation, signIn, SHOP } from "./helpers";

test("clock in succeeds inside the fence and fails with a distance message outside", async ({ page, context }) => {
  await signIn(page, "turner2"); // seeded as clocked out
  await page.goto("/clock");

  // Outside: ~460 m north of a 120 m radius site -> about 340 m away.
  await setLocation(context, north(-460).latitude, north(-460).longitude, 10);
  await page.getByRole("button", { name: "Clock in" }).click();
  await expect(page.locator("section[aria-labelledby=clock-heading]")).toContainText(/You are about 3[0-9]0 m from Main Shop\. Move closer and try again\./);
  await expect(page.locator("#clock-heading")).toHaveText("Clocked out");

  // Poor accuracy is rejected even at the centre.
  await setLocation(context, SHOP.latitude, SHOP.longitude, 400);
  await page.getByRole("button", { name: "Clock in" }).click();
  await expect(page.locator("section[aria-labelledby=clock-heading]")).toContainText(/too imprecise/, { timeout: 25_000 });

  // Inside with good accuracy.
  await setLocation(context, north(30).latitude, north(30).longitude, 9);
  await page.getByRole("button", { name: "Clock in" }).click();
  await expect(page.locator("#clock-heading")).toHaveText("Clocked in");

  // And out again.
  await page.getByRole("button", { name: "Clock out" }).click();
  await expect(page.locator("#clock-heading")).toHaveText("Clocked out");
});

test("supervisor sees flagged entries in the review queue", async ({ page }) => {
  await signIn(page, "supervisor");
  await page.goto("/review");
  await expect(page.getByRole("heading", { name: "Time review" })).toBeVisible();
  await expect(page.getByText("Too-perfect accuracy").first()).toBeVisible();
});
