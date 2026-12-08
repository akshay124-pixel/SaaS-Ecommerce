import { expect, type Page } from "@playwright/test";

/** Registers a brand-new merchant with a store; returns the dashboard base path. */
export async function newMerchant(page: Page, label = "Kora") {
  const n = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
  await page.goto("/register");
  await page.getByLabel("Your name").fill("Priya Sharma");
  await page.getByLabel("Work email").fill(`m${n}@example.test`);
  await page.getByLabel("Password", { exact: true }).fill("password123");
  await page.locator("input[name=acceptTerms]").check();
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL(/\/merchant\/new/);
  await page.getByLabel("Business name").fill(`${label} ${n.slice(-6)}`);
  await page.getByLabel("Store phone").fill("9876543210");
  await expect(page.getByText("Available")).toBeVisible();
  await page.getByRole("button", { name: "Create store" }).click();
  await page.waitForURL(/\/merchant\/[a-f0-9]{24}/);
  const id = page.url().match(/merchant\/([a-f0-9]{24})/)![1];
  return { base: `/merchant/${id}`, storeId: id, slug: `${label.toLowerCase()}-${n.slice(-6)}` };
}
