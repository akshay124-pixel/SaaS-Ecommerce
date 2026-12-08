import { test, expect } from "@playwright/test";
import { newMerchant } from "./helpers";

test.describe.configure({ mode: "serial" });

test("store setup guides a new merchant through editing on a phone", async ({ page }) => {
  const { base } = await newMerchant(page, "Mint");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${base}/builder`);
  const guide = page.getByRole("region", { name: "Store setup" });
  const panels = page.getByRole("navigation", { name: "Builder panels" });
  await expect(guide.getByRole("link", { name: "Upload store logo" })).toHaveAttribute("href", `${base}/settings/branding`);
  await expect(guide.getByRole("link", { name: /Next step.*Add a product/ })).toHaveAttribute("href", `${base}/products/new`);
  await guide.getByRole("button", { name: "Edit homepage" }).click();
  const heading = page.getByRole("complementary", { name: "Section settings" }).getByLabel("Heading", { exact: true }).first();
  await heading.fill("Welcome to Mint");
  await expect(page.getByText("Draft saved · not published")).toBeVisible();
  await panels.getByRole("button", { name: "Preview" }).click();
  await expect(page.frameLocator("#builder-preview").getByRole("heading", { name: "Welcome to Mint" })).toBeVisible();
  await page.getByRole("button", { name: "Editor actions" }).click();
  await expect(page.getByRole("menuitem", { name: "Undo" })).toBeEnabled();
  await page.keyboard.press("Escape");
  await panels.getByRole("button", { name: "Design" }).click();
  await page.getByRole("button", { name: "Add section" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("searchbox").fill("nothing matches this");
  await expect(dialog.getByText("No matching sections.", { exact: false })).toBeVisible();
  await dialog.getByRole("searchbox").fill("FAQ");
  await dialog.getByRole("button", { name: /FAQ/ }).first().click();
  await expect(page.getByRole("complementary", { name: "Section settings" }).getByRole("heading", { name: /FAQ/i })).toBeVisible();
  await expect(page.getByText("Draft saved · not published")).toBeVisible();
  await panels.getByRole("button", { name: "Preview" }).click();
  await expect(page.locator("#builder-preview")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.setViewportSize({ width: 1366, height: 900 });
  await expect(page.getByRole("complementary", { name: "Page structure" })).toBeVisible();
  await expect(page.getByRole("complementary", { name: "Section settings" })).toBeVisible();
});

test("onboarding opens after store creation and pages can be added", async ({ page }) => {
  const { base } = await newMerchant(page, "Bloom");
  await page.goto(`${base}/onboarding`);
  await expect(page.getByText("Step 1 of 6")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: "Business details" })).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.waitForURL(/step=brand/);

  await page.goto(`${base}/pages`);
  await page.getByRole("button", { name: "Add page" }).click();
  await page.locator("#pg-title").fill("Size guide");
  await page.getByRole("button", { name: "Create" }).click();
  await expect(page.getByText("/pages/size-guide")).toBeVisible();
});

test("builder edits autosave to the draft, show in preview, and stay off the live storefront", async ({ page, browser }) => {
  const { base, slug } = await newMerchant(page, "Fern");
  await page.goto(`${base}/builder`);
  const structure = page.getByRole("complementary", { name: "Page structure" });
  // Select the first section on the homepage and change its heading.
  await structure.locator("ol li").first().locator("button").nth(1).click();
  const inspector = page.getByRole("complementary", { name: "Section settings" });
  const heading = inspector.getByLabel("Heading", { exact: true }).first();
  await heading.fill("Monsoon edit is here");
  await expect(page.getByText("Draft saved · not published")).toBeVisible();
  await expect(page.frameLocator("#builder-preview").getByText("Monsoon edit is here").first()).toBeVisible();

  // Undo / redo.
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(heading).not.toHaveValue("Monsoon edit is here");
  await page.getByRole("button", { name: "Redo" }).click();
  await expect(heading).toHaveValue("Monsoon edit is here");

  // Keyboard drag-and-drop reorder of the first section.
  const rows = structure.locator("ol li");
  const firstName = (await rows.first().innerText()).trim();
  await rows.first().getByRole("button", { name: /Drag to reorder/ }).focus();
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Space");
  await expect(rows.nth(1)).toHaveText(firstName);

  await page.getByRole("radio", { name: "Tablet preview" }).click();
  await expect(page.locator("#builder-preview")).toHaveClass(/w-\[820px\]/);

  // Add a section.
  const before = await structure.locator("ol li").count();
  await page.getByRole("button", { name: "Add section" }).click();
  await page.getByRole("dialog").getByRole("button").filter({ hasText: "FAQ" }).first().click();
  await expect(structure.locator("ol li")).toHaveCount(before + 1);
  await expect(page.getByText("Draft saved · not published")).toBeVisible();

  // A visitor without the preview cookie never sees draft content (store not yet published).
  const visitor = await browser.newContext();
  const v = await visitor.newPage();
  await v.goto(`/store/${slug}`);
  await expect(v.getByText("getting ready to open")).toBeVisible();
  await expect(v.getByText("Monsoon edit is here")).toHaveCount(0);
  // A forged preview token is rejected.
  const res = await v.goto(`/api/preview?store=${base.split("/").pop()}&t=forged.123.abc`);
  expect(res?.status()).toBe(403);
  await visitor.close();
});
