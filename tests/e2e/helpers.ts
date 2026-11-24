import { expect, type BrowserContext, type Page } from "@playwright/test";

export const PASSWORD = "Demo!Shop2026";
export const SHOP = { latitude: 53.33652, longitude: -113.53088 };

export async function signIn(page: Page, who: string) {
  await page.goto("/");
  await page.getByLabel("Email").fill(`${who}@demo.shopledger.test`);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/dashboard/);
}

/** Mock the device position (accuracy in metres). */
export async function setLocation(context: BrowserContext, lat: number, lng: number, accuracy = 12) {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: lat, longitude: lng, accuracy });
}

/** Offset a point by metres north. */
export function north(m: number) {
  return { latitude: SHOP.latitude + m / 111_320, longitude: SHOP.longitude };
}
