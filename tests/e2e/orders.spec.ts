import { test, expect, type Page } from "@playwright/test";

/**
 * Merchant order lifecycle on the seeded demo store (npm run db:seed -- --confirm).
 * Needs the demo merchant's credentials:
 *   E2E_DEMO_EMAIL=demo@commerceos.dev E2E_DEMO_PASSWORD=... npx playwright test tests/e2e/orders.spec.ts
 */
const email = process.env.E2E_DEMO_EMAIL;
const password = process.env.E2E_DEMO_PASSWORD;
test.skip(!email || !password, "E2E_DEMO_EMAIL / E2E_DEMO_PASSWORD not set");

const STORE = "/store/linen-loom-demo";

async function placeGuestOrder(page: Page) {
  await page.goto(`${STORE}/products/khadi-everyday-shirt`);
  await page.getByRole("button", { name: /add to cart/i }).first().click();
  await expect(page.getByText("Added to your cart")).toBeVisible();
  await page.goto(`${STORE}/checkout`);
  await page.getByLabel("Email", { exact: true }).fill(`lifecycle${Date.now()}@example.test`);
  await page.getByLabel("Full name").fill("Ravi Kumar");
  await page.getByLabel("Mobile number").fill("9876543210");
  await page.getByLabel("House no., building, street").fill("4 Park Street");
  await page.getByLabel("City").fill("Kolkata");
  await page.getByLabel("State").selectOption("West Bengal");
  await page.getByLabel("PIN code").fill("700016");
  await page.getByRole("button", { name: /place order/i }).click();
  const heading = page.getByRole("heading", { name: /Order #\d+/ });
  await expect(heading).toBeVisible();
  return (await heading.textContent())!.match(/#(\d+)/)![1];
}

test("merchant takes a COD order from placed to delivered and paid", async ({ browser }) => {
  const shopper = await browser.newContext();
  const number = await placeGuestOrder(await shopper.newPage());
  await shopper.close();

  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto("/login");
  await page.getByLabel("Email").fill(email!);
  await page.getByLabel("Password", { exact: true }).fill(password!);
  await page.getByRole("button", { name: /sign in|log in/i }).click();
  await page.waitForURL(/\/merchant/);
  // The demo merchant owns several stores; pick the one the order was placed in.
  if (!/\/merchant\/[a-f0-9]{24}/.test(page.url())) await page.getByRole("link", { name: /Linen & Loom/ }).first().click();
  await page.waitForURL(/\/merchant\/[a-f0-9]{24}/);
  const base = page.url().match(/\/merchant\/[a-f0-9]{24}/)![0];

  await page.goto(`${base}/orders?q=${number}`);
  await page.getByRole("link", { name: `#${number}` }).first().click();
  await expect(page.getByRole("heading", { name: new RegExp(`#${number}`) })).toBeVisible();

  const step = async (button: string, confirm: string, fill?: () => Promise<void>) => {
    await page.getByRole("button", { name: button, exact: true }).first().click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    if (fill) await fill();
    await dialog.getByRole("button", { name: confirm, exact: true }).click();
    await expect(dialog).toBeHidden();
  };
  await step("Confirm order", "Confirm order");
  await step("Mark packed", "Mark packed");
  await step("Mark shipped", "Mark shipped", async () => {
    await page.getByLabel("Courier").fill("Delhivery");
    await page.getByLabel("Tracking number").fill("DL998877");
  });
  await step("Out for delivery", "Out for delivery");
  await step("Mark delivered", "Mark delivered");
  await step("Record COD payment", "Record", async () => {
    await page.getByLabel("Reference").fill(`REM-${number}`);
  });
  await expect(page.getByText("Delivered").first()).toBeVisible();
  await expect(page.getByText("DL998877").first()).toBeVisible();

  // Internal note is saved and shown on the timeline.
  await page.getByPlaceholder("Add a note").fill("Customer prefers evening delivery.");
  await page.getByRole("button", { name: "Add note" }).click();
  await expect(page.getByText("Customer prefers evening delivery.").first()).toBeVisible();
  await page.reload();
  await expect(page.getByText("Customer prefers evening delivery.").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Record COD payment" })).toHaveCount(0);
  await ctx.close();
});
