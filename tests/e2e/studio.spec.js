import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function collectPageErrors(page) {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  return errors;
}

test("paints a demo and exports the result as a PNG", async ({ page }) => {
  const pageErrors = collectPageErrors(page);
  await page.goto("/?nodemo=1", { waitUntil: "domcontentloaded" });

  await expect(page).toHaveTitle("Paint - JAS.BLACK");
  await expect(page.locator("#stage")).toBeVisible();
  await expect(page.locator("#edemo")).toBeVisible();

  await page.locator("#edemo").click();
  await expect(page.locator("#hint")).toContainText("Demo 1 of 4");
  await expect(page.locator("#savepng")).toBeEnabled();
  await expect.poll(() => page.evaluate(() => window.STUDIO?.S?.count ?? 0)).toBeGreaterThan(0);

  const downloadPromise = page.waitForEvent("download");
  await page.locator("#epng").click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/\.png$/i);

  const downloadPath = await download.path();
  expect(downloadPath).not.toBeNull();
  const contents = await readFile(downloadPath);
  expect(contents.subarray(0, PNG_SIGNATURE.length)).toEqual(PNG_SIGNATURE);
  await expect(page.locator("#hint")).toContainText("Saved", { timeout: 30_000 });
  expect(pageErrors).toEqual([]);
});

test("opens an image selected through the file picker", async ({ page }) => {
  const pageErrors = collectPageErrors(page);
  await page.goto("/?nodemo=1", { waitUntil: "domcontentloaded" });
  await page.locator("#file").setInputFiles("tests/fixtures/smoke-image.png");

  await expect(page.locator("#hint")).toContainText("Painting smoke-image", { timeout: 30_000 });
  await expect
    .poll(() =>
      page.evaluate(() => {
        const image = window.STUDIO?.S?.orig;
        return image instanceof HTMLImageElement ? [image.naturalWidth, image.naturalHeight] : null;
      }),
    )
    .toEqual([96, 72]);
  await expect(page.locator("#savepng")).toBeEnabled();
  await expect.poll(() => page.evaluate(() => window.STUDIO?.S?.count ?? 0)).toBeGreaterThan(0);
  expect(pageErrors).toEqual([]);
});
