import { test, expect } from "@playwright/test";
import { newMerchant } from "./helpers";

/**
 * Super Admin flows. Needs a platform admin on the target database:
 *   npm run admin:create -- --email admin@example.test
 *   E2E_ADMIN_EMAIL=... E2E_ADMIN_PASSWORD=... npx playwright test tests/e2e/admin.spec.ts
 */
const email = process.env.E2E_ADMIN_EMAIL;
const password = process.env.E2E_ADMIN_PASSWORD;
test.skip(!email || !password, "E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD not set");
test.describe.configure({ mode: "serial" });

test("merchants are kept out; admin records an offline payment, suspends and restores a store", async ({ browser }) => {
  const mctx = await browser.newContext();
  const mpage = await mctx.newPage();
  const { storeId, slug } = await newMerchant(mpage, "Ivy");
  // A merchant session can't reach the console (plain 404, existence not confirmed).
  expect((await mpage.goto("/admin"))?.status()).toBe(404);
  await mctx.close();

  const actx = await browser.newContext();
  const page = await actx.newPage();
  await page.goto("/login");
  await page.getByLabel("Email").fill(email!);
  await page.getByLabel("Password", { exact: true }).fill(password!);
  await page.getByRole("button", { name: /sign in|log in/i }).click();
  await page.waitForURL(/\/(admin|merchant)/);

  await page.goto(`/admin/stores/${storeId}`);
  await expect(page.getByText("Trial", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Record payment" }).click();
  await page.getByLabel("Payment reference").fill(`UTR${Date.now()}`);
  await page.getByRole("dialog").getByRole("button", { name: "Record payment" }).click();
  await expect(page.getByText("Payment recorded and subscription activated")).toBeVisible();
  await expect(page.getByText("Active", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Suspend store" }).click();
  await page.getByLabel(/Reason/).fill("E2E policy check");
  await page.getByRole("dialog").getByRole("button", { name: "Suspend" }).click();
  await expect(page.getByText("Suspended: E2E policy check")).toBeVisible();

  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto(`/store/${slug}`);
  await expect(visitor.getByText("currently unavailable")).toBeVisible();

  await page.getByRole("button", { name: "Restore store" }).click();
  await page.getByLabel(/Reason/).fill("E2E restore check");
  await page.getByRole("dialog").getByRole("button", { name: "Restore" }).click();
  await expect(page.getByRole("button", { name: "Suspend store" })).toBeVisible();
  await actx.close();
});
