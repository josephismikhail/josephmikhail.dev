import { test, expect } from "@playwright/test";

async function geometry(page, selector, text = false) {
  return page.locator(selector).evaluateAll(
    (elements, text) =>
      elements.flatMap((element) => {
        const range = document.createRange();
        range.selectNodeContents(element);
        const rects = text
          ? [...range.getClientRects()]
          : [element.getBoundingClientRect()];
        return rects.map((rect) => ({
          top: rect.top + scrollY,
          height: rect.height,
          width: rect.width,
        }));
      }),
    text,
  );
}

async function nextPaint(page) {
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
}

function expectStable(before, after) {
  expect(after).toHaveLength(before.length);
  for (let i = 0; i < before.length; i++) {
    for (const property of ["top", "height", "width"]) {
      expect(
        Math.abs(after[i][property] - before[i][property]),
        `element ${i} changed ${property} after its resource loaded`,
      ).toBeLessThanOrEqual(1);
    }
  }
}

for (const path of ["/", "/kartr/"]) {
  test(`content fits narrow screens when fonts cannot load on ${path}`, async ({
    page,
  }) => {
    await page.route("**/*.woff2", (route) => route.abort("failed"));
    for (const width of [320, 375, 390, 701, 768]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(path);
      await page.evaluate(() => document.fonts.ready);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
        `fallback-font overflow at ${width}px on ${path}`,
      ).toBeLessThanOrEqual(width);
      for (const link of await page.locator('a[href^="https:"]:visible').all()) {
        const box = await link.boundingBox();
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(width);
      }
    }
  });

  test(`late fonts replace the fallback typefaces on ${path}`, async ({
    page,
    browserName,
  }) => {
    let releaseFonts;
    const fontsHeld = new Promise((resolve) => {
      releaseFonts = resolve;
    });
    await page.route("**/*.woff2", async (route) => {
      await fontsHeld;
      await route.continue();
    });
    try {
      await page.goto(path, { waitUntil: "domcontentloaded" });
      await expect(page.locator("h1")).toBeVisible();
      // Exceed the optional-font deadline that previously left visitors in Arial.
      await page.waitForTimeout(400);
      await nextPaint(page);
      // The homepage title is hand-lettered artwork. The signup heading and
      // both pages' body copy use the local typeface.
      const selectors = path === "/"
        ? ['a[href="https://github.com/josephismikhail"]']
        : ["h1", ".lede"];
      const before = await Promise.all(
        selectors.map((selector) => geometry(page, selector, true)),
      );
      releaseFonts();
      await page.evaluate(() => document.fonts.ready);
      await nextPaint(page);
      // Measuring rendered glyphs catches optional fonts that are downloaded
      // (fonts.check returns true) but never actually replace the fallback.
      for (const [index, selector] of selectors.entries()) {
        expect(await geometry(page, selector, true)).not.toEqual(before[index]);
      }
      if (browserName === "chromium") {
        // Chromium also exposes which font actually painted each glyph.
        const cdp = await page.context().newCDPSession(page);
        await cdp.send("DOM.enable");
        await cdp.send("CSS.enable");
        const { root } = await cdp.send("DOM.getDocument");
        for (const selector of selectors) {
          const { nodeId } = await cdp.send("DOM.querySelector", {
            nodeId: root.nodeId,
            selector,
          });
          const { fonts } = await cdp.send("CSS.getPlatformFontsForNode", { nodeId });
          expect(fonts.some(font => font.isCustomFont && font.familyName === "Inter")).toBe(true);
        }
        await cdp.detach();
      }
    } finally {
      releaseFonts();
    }
  });
}

test("delayed sketches keep their reserved space while reading", async ({
  page,
}) => {
  let releaseArtwork;
  const artworkHeld = new Promise((resolve) => {
    releaseArtwork = resolve;
  });
  await page.route("**/*", async (route) => {
    if (route.request().resourceType() === "image") await artworkHeld;
    await route.continue();
  });
  try {
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await page.evaluate(async () => {
      // WebKit's fonts.ready can wait for document load, including held images.
      // Await these fonts directly so the two controlled resources stay independent.
      await document.fonts.load("20px Inter");
      document.querySelectorAll("main img").forEach((img) => {
        img.loading = "eager";
      });
    });
    await nextPaint(page);
    const before = await geometry(page, "main img:visible");
    expect(before.length).toBeGreaterThan(0);
    releaseArtwork();
    await page
      .locator("main img")
      .evaluateAll((images) => Promise.all(images.map((img) => img.decode())));
    await nextPaint(page);
    expectStable(before, await geometry(page, "main img:visible"));
  } finally {
    releaseArtwork();
  }
});
