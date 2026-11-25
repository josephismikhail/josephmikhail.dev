import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
const retained = [
  "https://ix-infra.com/",
  "https://github.com/josephismikhail",
  "https://www.linkedin.com/in/josephismikhail/",
  "https://www.instagram.com/joey._ix/",
  "https://www.tiktok.com/@joey._ix",
  "https://www.youtube.com/@joey_ixinfra",
  "https://x.com/josephismikhail",
];
test("homepage loads its identity, artwork and profile links", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const failures = [];
  page.on("response", (r) => {
    if (r.url().startsWith("http://127.0.0.1") && r.status() >= 400)
      failures.push(r.url());
  });
  await page.goto("/");
  await expect(page).toHaveTitle(/Joey/i);
  const heading = page.getByRole("heading", { level: 1 });
  await expect(heading).toHaveCount(1);
  await expect(heading).toHaveAccessibleName(/you can call me Joey/i);
  const brand = page.getByRole("banner").getByRole("link", { name: /Joey, back to top/i });
  await expect(brand).toHaveText("Joey");
  await expect(brand.locator("img")).toBeVisible();
  const portraitGap = await brand.evaluate((link) => {
    const walker = document.createTreeWalker(link, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      if (walker.currentNode.textContent.trim() === "Joey") {
        const text = document.createRange();
        text.selectNodeContents(walker.currentNode);
        return link.querySelector("img").getBoundingClientRect().left - text.getBoundingClientRect().right;
      }
    }
  });
  expect(portraitGap).toBeGreaterThanOrEqual(0);
  for (const href of retained)
    await expect(page.locator(`a[href="${href}"]`).first()).toBeVisible();
  await expect(
    page.locator('a[href*="facebook"], a[href^="mailto:"]'),
  ).toHaveCount(0);
  for (const img of await page.locator("img:visible").all()) {
    await img.scrollIntoViewIfNeeded();
    await expect
      .poll(() => img.evaluate((el) => el.complete && el.naturalWidth > 0), {
        timeout: 15000,
        message: `Image should finish loading: ${await img.getAttribute("src")}`,
      })
      .toBe(true);
  }
  expect(errors).toEqual([]);
  expect(failures).toEqual([]);
});
test("homepage keeps the portrait, work and social profiles distinct", async ({ page }) => {
  await page.goto("/");
  const main = page.getByRole("main");
  const wordmark = main.getByRole("heading", { level: 1 }).locator("img");
  const portrait = main.getByRole("img", { name: /Joey/i }).and(main.locator("img:not(h1 img)"));
  await expect(portrait).toBeVisible();
  expect(await portrait.evaluate((img) => img.currentSrc)).not.toBe(
    await wordmark.evaluate((img) => img.currentSrc),
  );
  // The source portrait is square. The retired composite embedded Joey in a landscape image.
  expect(await portrait.evaluate((img) => img.naturalWidth / img.naturalHeight)).toBe(1);
  await expect(page.getByText(/CTO at Ix/i)).toBeVisible();
  await expect(page.getByText(/here[’']s where you can find me elsewhere/i)).toBeVisible();
  await expect(page.getByText(/board member|\bday job\b/i)).toHaveCount(0);
  await expect(main.locator("figcaption:visible")).toHaveCount(0);
});
test("the mobile opening fills one portrait screen before the work section", async ({ page }) => {
  for (const viewport of [
    { width: 320, height: 568 },
    { width: 375, height: 667 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto("/");
    await page.evaluate(() => document.fonts.ready);
    const title = await page.getByRole("heading", { level: 1 }).boundingBox();
    const portrait = await page.getByRole("img", { name: /portrait of Joey/i }).boundingBox();
    const center = await page.evaluate(() => document.documentElement.clientWidth / 2);
    expect(title.y + title.height).toBeLessThanOrEqual(portrait.y);
    for (const box of [title, portrait]) {
      expect(Math.abs(box.x + box.width / 2 - center)).toBeLessThan(1);
    }
    const work = page.locator("section").filter({ has: page.locator('a[href="https://ix-infra.com/"]') });
    const top = await work.evaluate((section) => section.getBoundingClientRect().top + scrollY);
    expect(Math.abs(top - viewport.height), `work section starts at ${top}px on ${viewport.width}×${viewport.height}`).toBeLessThanOrEqual(16);
  }
});
test("no horizontal overflow across narrow, tablet and wide screens", async ({
  page,
}) => {
  for (const width of [
    320, 375, 390, 700, 701, 768, 1024, 1150, 1151, 1200, 1230, 1231, 1440,
    1920,
  ]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await page.evaluate(() => document.fonts.ready);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
      `overflow at ${width}px`,
    ).toBeLessThanOrEqual(width);
  }
});
test("profile links can receive visible focus in landscape", async ({
  page,
}) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  for (const href of retained) {
    const link = page.locator(`a[href="${href}"]`).first();
    await link.focus();
    await expect(link).toBeFocused();
    await expect(link).toBeInViewport({ ratio: 1 });
  }
});
test("hovered signup radios retain visible contrast", async ({ page }) => {
  await page.goto("/kartr/");
  const choice = page.locator(".choice").first();
  await choice.hover();
  await choice.evaluate((el) =>
    Promise.all(
      el
        .getAnimations({ subtree: true })
        .map((animation) => animation.finished),
    ),
  );
  const contrast = await choice.evaluate((el) => {
    const rgba = (color) => color.match(/[\d.]+/g).map(Number);
    const blend = (front, back) =>
      front
        .slice(0, 3)
        .map(
          (channel, i) =>
            channel * (front[3] ?? 1) + back[i] * (1 - (front[3] ?? 1)),
        );
    const luminance = (color) =>
      color
        .map((channel) => {
          const value = channel / 255;
          return value <= 0.04045
            ? value / 12.92
            : ((value + 0.055) / 1.055) ** 2.4;
        })
        .reduce(
          (sum, value, i) => sum + value * [0.2126, 0.7152, 0.0722][i],
          0,
        );
    const background = blend(
      rgba(getComputedStyle(el).backgroundColor),
      rgba(getComputedStyle(el.closest(".card")).backgroundColor),
    );
    const border = blend(
      rgba(getComputedStyle(el.querySelector("input")).borderTopColor),
      background,
    );
    const values = [luminance(background), luminance(border)].sort(
      (a, b) => a - b,
    );
    return (values[1] + 0.05) / (values[0] + 0.05);
  });
  expect(contrast).toBeGreaterThanOrEqual(3);
});
test("static hosting serves source assets and genuine missing-page errors", async ({
  page,
  request,
}) => {
  await page.goto("/");
  await expect(page.locator('link[rel="stylesheet"]')).toHaveAttribute(
    "href",
    "/style.css",
  );
  const icon = page.locator('link[rel~="icon"]').first();
  const iconURL = await icon.evaluate((link) => link.href);
  const iconResponse = await request.get(iconURL);
  expect(iconResponse.status()).toBe(200);
  expect(iconResponse.headers()["content-type"]).toMatch(/^image\//);
  for (const path of ["/style.css", "/kartr/", "/kartr-theme.css"]) {
    expect((await request.get(path)).status()).toBe(200);
  }
  expect((await request.get("/does-not-exist/")).status()).toBe(404);
});
test("both pages meet WCAG AA automated accessibility checks", async ({
  page,
}) => {
  for (const path of ["/", "/kartr/"]) {
    await page.goto(path);
    await page.evaluate(() => document.fonts.ready);
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    expect(results.violations).toEqual([]);
  }
});
test("keyboard users can skip to the main content", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.locator("h1")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: /skip/i })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
});
test("homepage and signup remain usable without JavaScript", async ({
  browser,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto("http://127.0.0.1:4173/");
  await expect(page.locator("h1")).toBeVisible();
  for (const href of retained)
    await expect(page.locator(`a[href="${href}"]`).first()).toBeVisible();
  await page.goto("http://127.0.0.1:4173/kartr/");
  await expect(page.locator("#signup")).toHaveAttribute("method", /post/i);
  await expect(page.locator("#signup")).toHaveAttribute(
    "action",
    /docs.google.com/,
  );
  await page.getByLabel("Other", { exact: true }).check();
  await expect(page.locator("#other")).toBeVisible();
  await context.close();
});
async function fill(page) {
  await page.getByLabel("Name", { exact: true }).fill("Test Reader");
  await page.getByLabel("Email", { exact: true }).fill("reader@example.com");
  await page.getByLabel("Other", { exact: true }).check();
  await page.locator("#other").fill("A personal research project");
}
test("signup validation and mocked submission preserve the form contract", async ({
  page,
}) => {
  let payload;
  await page.route("https://docs.google.com/**", async (route) => {
    payload = new URLSearchParams(route.request().postData());
    await route.fulfill({ status: 200, body: "" });
  });
  await page.goto("/kartr/");
  await page.getByRole("button", { name: "Request alpha access" }).click();
  await expect(page.getByRole("alert")).toContainText("Please enter your name");
  await fill(page);
  await page.getByRole("button", { name: "Request alpha access" }).click();
  await expect(page.getByRole("status")).toContainText("You’re on the list");
  expect(payload.get("entry.2087374943")).toBe("Joey_Website");
  expect(payload.get("entry.1838877468")).toBe("__other_option__");
  expect(payload.get("entry.1838877468.other_option_response")).toBe(
    "A personal research project",
  );
});
test("failed signup restores fields and provides fallback without losing answers", async ({
  page,
}) => {
  await page.route("https://docs.google.com/**", (route) =>
    route.abort("failed"),
  );
  await page.goto("/kartr/");
  await fill(page);
  await page.getByRole("button", { name: "Request alpha access" }).click();
  await expect(page.getByRole("alert")).toContainText("We couldn’t reach");
  await expect(
    page.getByRole("link", { name: "Use the original signup form" }),
  ).toBeVisible();
  await expect(page.getByLabel("Name", { exact: true })).toBeEnabled();
  await expect(page.locator("#other")).toHaveValue(
    "A personal research project",
  );
  await page.getByLabel("School work", { exact: true }).check();
  await expect(page.locator("#other")).toBeHidden();
  await expect(page.locator("#other")).toHaveValue("");
});
