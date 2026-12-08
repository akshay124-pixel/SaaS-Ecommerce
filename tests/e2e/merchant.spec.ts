import { test, expect } from "@playwright/test";
import { newMerchant } from "./helpers";

test.describe.configure({ mode: "serial" });

test("merchant creates a product with size variants and finds it in the list", async ({ page }) => {
  const { base } = await newMerchant(page);
  await page.goto(`${base}/products/new`);
  await page.locator("#p-name").fill("Stoneware Mug");
  await page.getByRole("button", { name: "Add option" }).click();
  await page.locator("#optv-0").fill("S, M, L,");
  await expect(page.getByRole("cell", { name: "S", exact: true })).toBeVisible();
  for (const size of ["S", "M", "L"]) {
    await page.getByLabel(`Price for ${size}`, { exact: true }).fill("499");
    await page.getByLabel(`Stock for ${size}`, { exact: true }).fill("10");
  }
  await page.getByRole("button", { name: "Save & publish" }).click();
  await expect(page.getByText("Product created")).toBeVisible();
  await page.waitForURL(/\/products\/[a-f0-9]{24}$/);
  await expect(page.getByRole("heading", { name: "Stoneware Mug" })).toBeVisible();
  await expect(page.getByText("active", { exact: true })).toBeVisible();

  await page.goto(`${base}/products`);
  await expect(page.getByRole("link", { name: /Stoneware Mug/ })).toBeVisible();
  await expect(page.getByText("30 available")).toBeVisible();
});

test("a merchant cannot open another merchant's store (404, not 403)", async ({ page, browser }) => {
  const a = await newMerchant(page, "Alpha");
  const other = await browser.newPage();
  await newMerchant(other, "Beta");
  const res = await other.goto(a.base);
  expect(res?.status()).toBe(404);
  await other.close();
});
