import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const repository = "https://github.com/ix-infrastructure/Ix";
const repoApi = "https://api.github.com/repos/ix-infrastructure/Ix";
const profiles = [
  "https://github.com/josephismikhail",
  "https://www.linkedin.com/in/josephismikhail/",
  "https://www.instagram.com/joey._ix/",
  "https://www.tiktok.com/@joey._ix",
  "https://www.youtube.com/@joey_ixinfra",
  "https://x.com/josephismikhail",
];
const externalLinks = [repository, ...profiles];

test.beforeEach(async ({ page }) => {
  await page.route(repoApi, route => route.fulfill({ json: { stargazers_count: 2371 } }));
});

function counter(page) {
  return page.getByRole("banner").getByRole("link");
}

test("the homepage loads the portrait, lettering, favicon and six profiles", async ({ page, request }) => {
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("response", response => {
    if (response.status() >= 400) errors.push(response.url());
  });
  await page.goto("/");
  await expect(page).toHaveTitle(/Joey/i);
  await expect(page.getByRole("heading", { level: 1 })).toHaveAccessibleName(/you can call me Joey/i);
  await expect(page.getByRole("img", { name: /portrait of Joey/i })).toBeVisible();
  await page.locator("main img").evaluateAll(images => Promise.all(images.map(img => img.decode())));
  const icon = await page.locator('link[rel="icon"]').getAttribute("href");
  const response = await request.get(icon);
  expect(response.ok()).toBe(true);
  expect(response.headers()["content-type"]).toMatch(/^image\//);
  await expect(counter(page)).toHaveAttribute("href", repository);
  const links = page.getByRole("navigation", { name: "Social profiles" }).getByRole("link");
  await expect(links).toHaveCount(profiles.length);
  for (const href of profiles) {
    await expect(links.and(page.locator(`[href="${href}"]`))).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test("the Ix link loads a formatted star count and reuses it on reload", async ({ page }) => {
  let requests = 0;
  page.on("request", request => {
    if (request.url() === repoApi) requests++;
  });
  await page.goto("/");
  await expect(counter(page)).toHaveAccessibleName("Ix on GitHub 2,371 stars");
  await page.reload();
  await expect(counter(page)).toHaveAccessibleName("Ix on GitHub 2,371 stars");
  expect(requests).toBe(1);
});

test("GitHub rate limits keep the last star count and the link usable", async ({ page }) => {
  await page.goto("/");
  await expect(counter(page)).toContainText("2,371");
  await page.clock.setFixedTime(new Date(Date.now() + 11 * 60_000));
  await page.route(repoApi, route => route.fulfill({ status: 403 }));
  const retry = page.waitForResponse(repoApi);
  await page.reload();
  expect((await retry).status()).toBe(403);
  await expect(counter(page)).toHaveAttribute("href", repository);
  await expect(counter(page)).toHaveAccessibleName("Ix on GitHub 2,371 stars");
});

async function expectNoteAligned(button) {
  await expect(button.locator(".token-note")).toBeInViewport({ ratio: 1 });
  const badge = await button.boundingBox();
  const arrow = await button.locator(".arrow").boundingBox();
  expect(arrow.x).toBeGreaterThan(badge.x + badge.width);
  expect(Math.abs(arrow.y + arrow.height / 2 - (badge.y + badge.height / 2))).toBeLessThan(1);
}

test("the Ix counter sits on the left on desktop and centers on phones", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/");
  const button = counter(page);
  await expect(button).toHaveAccessibleDescription("save tokens");
  await expectNoteAligned(button);
  const header = await page.getByRole("banner").boundingBox();
  expect(Math.abs((await button.boundingBox()).x - header.x)).toBeLessThan(1);

  await page.setViewportSize({ width: 390, height: 844 });
  const bounds = await button.boundingBox();
  expect(Math.round(bounds.x + bounds.width / 2)).toBe(195);
});

test("the portrait, lettering and links fit one phone screen", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  for (const viewport of [
    { width: 320, height: 568 },
    { width: 375, height: 667 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(viewport);
    await expect(page.getByRole("heading", { level: 1 })).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole("img", { name: /portrait of Joey/i })).toBeInViewport({ ratio: 0.9 });
    await expectNoteAligned(counter(page));
    const footer = await page.getByRole("contentinfo").boundingBox();
    expect(footer.y).toBeGreaterThanOrEqual(viewport.height * 0.8);
    for (const href of externalLinks) {
      const link = page.locator(`a[href="${href}"]`);
      await expect(link).toBeInViewport({ ratio: 1 });
      await expect(link).toHaveAccessibleName(/\S/);
    }
  }
});

test("enlarged text keeps the Ix counter and note on a narrow screen", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  for (const size of [150, 200]) {
    await page.addStyleTag({ content: `:root { font-size: ${size}% }` });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    await expect(counter(page)).toBeInViewport({ ratio: 1 });
    await expectNoteAligned(counter(page));
  }
});

test("no horizontal overflow across phone, tablet and desktop widths", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  for (const width of [320, 390, 440, 441, 512, 513, 740, 741, 768, 950, 951, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollWidth, `overflow at ${width}px`).toBeLessThanOrEqual(width);
  }
});

test("keyboard users can skip to the portrait and focus all links in landscape", async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: /skip/i })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
  for (const href of externalLinks) {
    const link = page.locator(`a[href="${href}"]`);
    await link.focus();
    await expect(link).toBeFocused();
    await expect(link).toBeInViewport({ ratio: 1 });
  }
});

test("the homepage passes automated WCAG AA checks", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(results.violations).toEqual([]);
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });
  test("the heading and all external links remain available", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    for (const href of externalLinks) {
      await expect(page.locator(`a[href="${href}"]`)).toBeVisible();
    }
  });
});
