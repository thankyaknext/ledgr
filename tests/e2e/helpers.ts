import { expect, type BrowserContext, type Page } from "@playwright/test";

export const PASSWORD = "Demo!Shop2026";
/** Lathe Bay centre (a north-up 70 x 70 m square). */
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

/** Choose a machine in a log form's Machine dropdown by its name (e.g. "L2"). */
export async function pickMachine(page: Page, name: string) {
  const select = page.getByLabel("Machine", { exact: true });
  const value = await select.evaluate((el, n) => {
    const opt = [...(el as HTMLSelectElement).options].find((o) => o.text.trim().split(/\s|\(/)[0] === n);
    return opt?.value ?? "";
  }, name);
  if (!value) throw new Error(`Machine ${name} not found`);
  await select.selectOption(value);
}
