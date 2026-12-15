import { test, expect } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.route("https://api.github.com/**", route => route.abort());
});

test("the links fit narrow screens without the local font", async ({ page }) => {
  await page.route("**/*.woff2", route => route.abort());
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  for (const width of [320, 375, 390, 740, 741, 768]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    for (const link of await page.locator('a[href^="https:"]').all()) {
      const box = await link.boundingBox();
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
    }
  }
});

test("a slow Inter download replaces the fallback font on the star count", async ({ page, browserName }) => {
  const font = Promise.withResolvers();
  await page.route("**/*.woff2", async route => {
    await font.promise;
    await route.continue();
  });
  // Range geometry verifies painted glyphs even when the element has a fixed size.
  const metrics = () => page.locator("#star-count").evaluate(element => {
    const range = document.createRange();
    range.selectNodeContents(element);
    const { width, height, top } = range.getBoundingClientRect();
    return { width, height, top };
  });
  try {
    await page.goto("/", { waitUntil: "domcontentloaded" });
    // A late font must still replace the fallback after the optional-font deadline.
    await page.waitForTimeout(400);
    const before = await metrics();
    font.resolve();
    await page.evaluate(() => document.fonts.ready);
    await expect.poll(metrics).not.toEqual(before);
    if (browserName === "chromium") {
      const cdp = await page.context().newCDPSession(page);
      await cdp.send("DOM.enable");
      await cdp.send("CSS.enable");
      const { root } = await cdp.send("DOM.getDocument");
      const { nodeId } = await cdp.send("DOM.querySelector", {
        nodeId: root.nodeId,
        selector: "#star-count",
      });
      const { fonts } = await cdp.send("CSS.getPlatformFontsForNode", { nodeId });
      expect(fonts.some(f => f.isCustomFont && f.familyName === "Inter")).toBe(true);
      await cdp.detach();
    }
  } finally {
    font.resolve();
  }
});

test("the portrait and lettering reserve their space while loading", async ({ page }) => {
  const artwork = Promise.withResolvers();
  await page.route("**/assets/ink/**", async route => {
    await artwork.promise;
    await route.continue();
  });
  const images = page.locator("main img");
  const geometry = () => images.evaluateAll(elements => elements.map(element => {
    const { x, y, width, height } = element.getBoundingClientRect();
    return { x, y, width, height };
  }));
  try {
    await page.goto("/", { waitUntil: "domcontentloaded" });
    // WebKit can defer document.fonts.ready until held images finish loading.
    await page.evaluate(() => document.fonts.load("20px Inter"));
    const before = await geometry();
    expect(before).toHaveLength(2);
    artwork.resolve();
    await images.evaluateAll(elements => Promise.all(elements.map(image => image.decode())));
    const after = await geometry();
    before.forEach((box, i) => {
      for (const key of Object.keys(box)) {
        expect(Math.abs(after[i][key] - box[key])).toBeLessThanOrEqual(1);
      }
    });
  } finally {
    artwork.resolve();
  }
});
