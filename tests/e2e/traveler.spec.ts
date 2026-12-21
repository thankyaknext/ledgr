import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

test("traveler: off by default, then a pre-cut job is received, sent to a lathe, closed short, and an operator sees who's next", async ({ page, browser }) => {
  // Owner opens WO-1539's page: no Traveler button while the module is off.
  await signIn(page, "robert.katana");
  await page.goto("/orders");
  await page.goto((await page.getByRole("link", { name: "WO-1539", exact: true }).first().getAttribute("href"))!);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("WO-1539");
  await expect(page.getByRole("link", { name: "Traveler" })).toHaveCount(0);

  // Turn it on.
  await page.goto("/admin/settings");
  await page.getByRole("switch", { name: "Turn on the traveler" }).click();
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByText("Settings saved.")).toBeVisible();

  // A new pre-cut work order.
  const number = `TRV-${Date.now().toString().slice(-6)}`;
  await page.goto("/orders");
  await page.getByRole("button", { name: "New work order" }).click();
  await page.getByLabel(/^Number/).fill(number);
  await page.getByLabel(/^Quantity ordered/).fill("10");
  await page.getByRole("switch", { name: /Pre-cut material/ }).click();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(number);
  await page.getByRole("link", { name: "Traveler" }).click();
  await expect(page).toHaveURL(/\/t\/[a-z0-9]{8}$/);
  const travelerUrl = page.url();
  await expect(page.getByText("Pre-cut", { exact: true })).toBeVisible();
  // Pre-cut: no saw steps on the route.
  const route = page.getByRole("list", { name: "Route" });
  await expect(route).not.toContainText("Released to saw");

  // Receive 6 of 10 pre-cut blanks.
  await expect(page.getByRole("heading", { name: "Material received" })).toBeVisible();
  await page.getByLabel(/^Pieces/).fill("6");
  await page.getByLabel("Heat / lot").fill("H-4411");
  await page.getByRole("button", { name: /Confirm: Material received/ }).click();
  await expect(page.getByText("Material received: confirmed.")).toBeVisible();
  await expect(page.getByRole("list").filter({ hasText: "Heat/lot H-4411" })).toContainText("6 pcs");

  // Two steps are open now; can't send more to a lathe than were received.
  await page.getByRole("radio", { name: "Ready at workstation" }).click();
  await page.getByLabel(/^Pieces/).fill("7");
  await page.getByLabel("Machine", { exact: true }).selectOption({ label: "L1" });
  await page.getByRole("button", { name: /Confirm: Ready at workstation/ }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Only 6 more pieces" }).first()).toBeVisible();
  await page.getByLabel(/^Pieces/).fill("6");
  await page.getByRole("button", { name: /Confirm: Ready at workstation/ }).click();
  await expect(page.getByText("Ready at workstation: confirmed.")).toBeVisible();

  // The other 4 blanks never came: a supervisor closes receiving short, with a reason.
  await page.getByRole("button", { name: "Supervisor action" }).click();
  await page.getByLabel("What").selectOption("close_step");
  await page.getByLabel("Step", { exact: true }).selectOption("material_received");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("Write the reason");
  await page.getByLabel(/^Reason/).fill("Supplier short-shipped 4 blanks");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Exception · Closed short")).toBeVisible();
  await expect(page.getByText("Supplier short-shipped 4 blanks")).toBeVisible();
  // Receiving closed at 6, so 6 at the lathe is enough: the job is now at shipping.
  await expect(page.getByText("At: Received for shipping")).toBeVisible();

  // An operator (Saw/Turning/Milling) can't receive for shipping and is told who does.
  const ctx2 = await browser.newContext();
  const op = await ctx2.newPage();
  await signIn(op, "justin.brunner");
  await op.goto(travelerUrl);
  await expect(op.getByRole("status").filter({ hasText: "Next:" })).toContainText("confirmed by Shipping & receiving");
  await expect(op.getByRole("button", { name: /^Confirm/ })).toHaveCount(0);
  await expect(op.getByRole("button", { name: "Supervisor action" })).toHaveCount(0);
  await ctx2.close();

  // A scanned printout with a wrong key shows the job but no buttons.
  await page.goto(`${travelerUrl}?k=not-the-right-key`);
  await expect(page.getByText("This QR code doesn't match")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Confirm/ })).toHaveCount(0);
});

test("traveler: a supervisor prints the QR, the link opens the traveler, and replacing it retires old printouts", async ({ page, browser }) => {
  // Runs after the first test, which turned the traveler on.
  await signIn(page, "jeffrey.penalba");
  await page.goto("/orders");
  await page.goto((await page.getByRole("link", { name: "WO-1539", exact: true }).first().getAttribute("href"))!);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("WO-1539");
  await page.getByRole("link", { name: /Print \/ QR/ }).click();
  await expect(page).toHaveURL(/\/t\/[a-z0-9]{8}\/print$/);
  await expect(page.getByRole("img", { name: "QR code for traveler WO-1539" }).locator("svg")).toBeVisible();
  await expect(page.locator("[data-print-sheet]")).toContainText("Received for shipping");
  const link = (await page.locator("span.font-mono").filter({ hasText: "/t/" }).textContent())!.trim();
  expect(link).toMatch(/\/t\/[a-z0-9]{8}\?k=[A-Za-z0-9_-]{22}$/);
  const scanPath = new URL(link).pathname + new URL(link).search;

  // Stickers layout: six copies.
  await page.getByRole("link", { name: "QR stickers" }).click();
  await expect(page.getByRole("img", { name: /QR sticker \d for WO-1539/ })).toHaveCount(6);

  // The printed link opens the traveler with no warning.
  await page.goto(scanPath);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("WO-1539");
  await expect(page.getByText("This printout was replaced")).toHaveCount(0);

  // Replace the QR: the old printout now shows "replaced" with no buttons.
  await page.goto(new URL(link).pathname + "/print");
  await page.getByRole("button", { name: "Replace QR" }).click();
  await page.getByRole("button", { name: "Replace QR code" }).click();
  await expect(page.getByText(/New QR code made/)).toBeVisible();
  await page.goto(scanPath);
  await expect(page.getByText("This printout was replaced")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Confirm/ })).toHaveCount(0);

  // Operators can't open the print page.
  const ctx2 = await browser.newContext();
  const op = await ctx2.newPage();
  await signIn(op, "justin.brunner");
  await op.goto(new URL(link).pathname + "/print");
  await expect(op).toHaveURL(/\/dashboard/);
  await ctx2.close();
});

test("traveler: signing in from a scanned link comes back to the traveler", async ({ page }) => {
  await page.goto("/t/abcdefgh?k=x");
  await expect(page).toHaveURL(/\/\?next=%2Ft%2Fabcdefgh/);
});

test("traveler: a supervisor uploads the customer's PDF and prints it with the header and QR added", async ({ page }) => {
  // Runs after the first test, which turned the traveler on.
  const { PDFDocument } = await import("pdf-lib");
  const doc = await PDFDocument.create();
  const p = doc.addPage([792, 612]);
  p.drawRectangle({ x: 36, y: 36, width: 720, height: 460, borderWidth: 1 }); // drawing frame, top margin left blank
  const buffer = Buffer.from(await doc.save());

  await signIn(page, "jeffrey.penalba");
  await page.goto("/orders");
  await page.goto((await page.getByRole("link", { name: "WO-1539", exact: true }).first().getAttribute("href"))!);
  await expect(page.getByText("PO# M016328-01")).toBeVisible();
  await expect(page.getByRole("heading", { name: /Work order sheet/ })).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.locator('input[type=file][accept*="pdf"]').setInputFiles({ name: "drawing.pdf", mimeType: "application/pdf", buffer });
  await expect(page.getByText(/top margin is blank/)).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "Upload", exact: true }).click();
  await expect(page.getByText("Work order sheet uploaded.")).toBeVisible();

  const href = await page.getByRole("link", { name: "Print with QR" }).first().getAttribute("href");
  const res = await page.request.get(href!);
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toBe("application/pdf");
  const out = await PDFDocument.load(await res.body());
  expect(out.getPageCount()).toBe(1);
  expect(out.getPage(0).getSize()).toEqual({ width: 792, height: 612 }); // drawing not shrunk

  // Operators can't print sheets (the QR is a key).
  await page.context().clearCookies();
  await signIn(page, "justin.brunner");
  const denied = await page.request.get(href!);
  expect(denied.status()).toBe(403);
});
