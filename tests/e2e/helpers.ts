import { expect, type BrowserContext, type Page } from "@playwright/test";

export const PASSWORD = "Demo!Shop2026";
/** Lathe Bay centre (a north-up square, 70 m to each side). */
export const SHOP = { latitude: 51.65106600144373, longitude: -113.87798299312846 };

export async function signIn(page: Page, who: string) {
  await page.goto("/");
  await page.getByLabel("Email").fill(`${who}@csrmachine.test`);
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
  return { latitude: SHOP.latitude + m / 111_195, longitude: SHOP.longitude };
}
