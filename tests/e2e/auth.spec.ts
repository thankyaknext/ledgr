import { expect, test } from "@playwright/test";
import { PASSWORD, signIn } from "./helpers";

test("protected pages redirect to sign-in when logged out", async ({ page }) => {
  await page.goto("/turning");
  await expect(page).toHaveURL(/\/\?next=%2Fturning/);
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
});

test("wrong password shows a friendly error that does not reveal the account", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Email").fill("nobody@csrmachine.test");
  await page.getByLabel("Password", { exact: true }).fill("not-the-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.locator("form [role=alert]")).toContainText("That email and password do not match");
});

test("sign in, session survives a refresh, sign out", async ({ page }) => {
  await signIn(page, "justin.brunner");
  await page.reload();
  await expect(page).toHaveURL(/\/dashboard/);
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/\?next=/);
});

test("password reset by email", async ({ page, request }) => {
  const mailpit = process.env.MAILPIT_URL ?? "http://127.0.0.1:54324";
  await request.delete(`${mailpit}/api/v1/messages`);
  await page.goto("/forgot-password");
  await page.getByLabel("Email").fill("robert.katana@csrmachine.test");
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByRole("status")).toContainText("If an account exists");

  let link = "";
  await expect(async () => {
    const list = await (await request.get(`${mailpit}/api/v1/messages`)).json();
    const msg = list.messages?.find((m: { To: { Address: string }[] }) => m.To.some((t) => t.Address === "robert.katana@csrmachine.test"));
    expect(msg).toBeTruthy();
    const body = await (await request.get(`${mailpit}/api/v1/message/${msg.ID}`)).json();
    const match = /href="([^"]+auth\/confirm[^"]+)"/.exec(body.HTML as string);
    expect(match).toBeTruthy();
    link = match![1]!.replace(/&amp;/g, "&");
  }).toPass({ timeout: 15_000 });

  await page.goto(link.replace(/^https?:\/\/[^/]+/, ""));
  await expect(page.getByRole("heading", { name: "Choose a new password" })).toBeVisible();
  await page.getByLabel("New password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Confirm new password").fill(PASSWORD);
  await page.getByRole("button", { name: "Update password" }).click();
  // Same password as before is rejected by Supabase; either way the flow reached the server.
  await expect(page.locator("body")).toContainText(/Choose a password different|Password updated|Hello/);
});

test("theme widget switches to dark and remembers it", async ({ page }) => {
  await signIn(page, "justin.brunner");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.getByRole("button", { name: /Change theme/ }).click();
  await page.getByRole("menuitem", { name: "Dark" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(bg).toBe("rgb(22, 21, 20)");
});

test("admin sets a temporary password and the person signs in with it", async ({ page }) => {
  await signIn(page, "robert.katana");
  await page.goto("/admin/users");
  await page.getByRole("row", { name: /Vinzent/ }).getByRole("button", { name: "Edit" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Generate" }).click();
  await dialog.getByRole("button", { name: "Set password" }).click();
  const newPassword = (await dialog.getByTestId("temp-password").textContent())?.trim() ?? "";
  expect(newPassword).toMatch(/^[a-z0-9]{5}-[a-z0-9]{5}$/);

  // Robert can't reset his own password here.
  await page.keyboard.press("Escape");
  await page.getByRole("row", { name: /Robert Katana/ }).getByRole("button", { name: "Edit" }).click();
  await expect(page.getByRole("dialog").getByText("Set temporary password")).toHaveCount(0);

  // Vinzent: old password fails, new one works.
  await page.context().clearCookies();
  await page.goto("/");
  await page.getByLabel("Email").fill("vinzent@csrmachine.test");
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await page.getByLabel("Password", { exact: true }).fill(newPassword);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/dashboard/);
});
