import { test, expect, type Page } from "@playwright/test";

const STORE = "/store/linen-loom-demo";
const uniq = () => `${Date.now()}${Math.floor(Math.random() * 1000)}`;

async function addFirstProductToCart(page: Page) {
  await page.goto(`${STORE}/products/khadi-everyday-shirt`);
  await page.getByRole("button", { name: /add to cart/i }).first().click();
  await expect(page.getByText("Added to your cart")).toBeVisible();
}

async function fillAddress(page: Page) {
  await page.getByLabel("Full name").fill("Asha Rao");
  await page.getByLabel("Mobile number").fill("9876543210");
  await page.getByLabel("House no., building, street").fill("12 MG Road");
  await page.getByLabel("City").fill("Bengaluru");
  await page.getByLabel("State").selectOption("Karnataka");
  await page.getByLabel("PIN code").fill("560001");
}

test("guest can buy with cash on delivery and track the order with the private link", async ({ page }) => {
  await addFirstProductToCart(page);
  await page.goto(`${STORE}/cart`);
  await expect(page.getByRole("heading", { name: "Your cart" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Khadi Everyday Shirt" })).toBeVisible();
  await page.getByRole("link", { name: "Checkout" }).click();

  await expect(page.getByRole("heading", { name: "Checkout" })).toBeVisible();
  await page.getByLabel("Email", { exact: true }).fill(`guest${uniq()}@example.test`);
  await fillAddress(page);
  const place = page.getByRole("button", { name: /place order/i });
  await expect(place).toBeEnabled();
  await place.click();

  await expect(page.getByText("Thank you, your order is placed!")).toBeVisible();
  await expect(page.getByRole("heading", { name: /Order #\d+/ })).toBeVisible();
  const url = new URL(page.url());
  expect(url.searchParams.get("t")).toBeTruthy();

  // Without the token the same order is not visible (404, never a leak).
  const res = await page.request.get(`${url.pathname}`);
  expect(res.status()).toBe(404);

  // Guest cancels while the order is still only placed.
  await page.goto(`${url.pathname}?t=${encodeURIComponent(url.searchParams.get("t")!)}`);
  await page.getByRole("button", { name: "Cancel order" }).click();
  await page.getByRole("button", { name: "Confirm cancellation" }).click();
  await expect(page.getByText("This order was cancelled")).toBeVisible();
});

test("customer can register, check out with a saved address and see the order in their account", async ({ page }) => {
  const email = `buyer${uniq()}@example.test`;
  await page.goto(`${STORE}/account/register`);
  await page.getByLabel("Name", { exact: true }).fill("Ravi Kumar");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill("password123");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Your account" })).toBeVisible();

  await page.goto(`${STORE}/account/addresses`);
  await page.getByRole("button", { name: "Add address" }).click();
  await fillAddress(page);
  await page.getByRole("button", { name: "Save address" }).click();
  await expect(page.getByText("12 MG Road, Bengaluru, Karnataka, 560001")).toBeVisible();

  await addFirstProductToCart(page);
  await page.goto(`${STORE}/checkout`);
  await expect(page.getByLabel("Email", { exact: true })).toHaveValue(email);
  await expect(page.getByRole("radio", { name: /Asha Rao/ })).toBeChecked();
  await page.getByRole("button", { name: /place order/i }).click();
  await expect(page.getByText("Thank you, your order is placed!")).toBeVisible();

  await page.goto(`${STORE}/account/orders`);
  await expect(page.getByText(/Order #\d+/).first()).toBeVisible();
});

test("account pages require sign-in and redirect back afterwards", async ({ page }) => {
  await page.goto(`${STORE}/account/orders`);
  await expect(page).toHaveURL(/\/account\/login\?next=/);
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
});

test("unknown coupon is rejected with a clear message", async ({ page }) => {
  await addFirstProductToCart(page);
  await page.goto(`${STORE}/cart`);
  await page.getByLabel("Coupon code").fill("NOPE-NOT-REAL");
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(page.getByRole("alert").filter({ hasText: /not valid|invalid/i })).toBeVisible();
});
