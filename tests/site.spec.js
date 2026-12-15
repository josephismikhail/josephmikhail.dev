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

function portrait(page) {
  return page.getByRole("main").getByRole("img", { name: /portrait.*Joey|Joey.*portrait/i });
}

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
  await expect(page.getByRole("banner").getByRole("link")).toHaveCount(1);
  await expect(page.getByRole("banner").locator("img")).toHaveCount(0);
  await expect(page.getByRole("banner")).not.toContainText(/Star Ix|Joey/i);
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

test("the Ix link loads a formatted star count and reuses it on reload", async ({ page }) => {
  let requests = 0;
  page.on("request", request => {
    if (request.url() === repoApi) requests++;
  });
  await page.goto("/");
  const button = page.getByRole("banner").getByRole("link");
  await expect(button).toHaveAccessibleName("Ix on GitHub 2,371 stars");
  await page.reload();
  await expect(button).toHaveAccessibleName("Ix on GitHub 2,371 stars");
  expect(requests).toBe(1);
});

test("GitHub rate limits keep the last star count and the link usable", async ({ page }) => {
  await page.goto("/");
  const button = page.getByRole("banner").getByRole("link");
  await expect(button).toContainText("2,371");
  await page.clock.setFixedTime(new Date(Date.now() + 11 * 60_000));
  await page.route(repoApi, route => route.fulfill({ status: 403 }));
  const retry = page.waitForResponse(repoApi);
  await page.reload();
  expect((await retry).status()).toBe(403);
  await expect(button).toHaveAttribute("href", repository);
  await expect(button).toHaveAccessibleName("Ix on GitHub 2,371 stars");
});

test("the Ix repository is in the header and all personal profiles are together", async ({ page }) => {
  await page.goto("/");
  await expect(portrait(page)).toBeVisible();
  await expect(page.getByRole("banner").locator(`a[href="${repository}"]`)).toBeVisible();
  const elsewhere = page.locator("#follow");
  for (const href of profiles)
    await expect(elsewhere.locator(`a[href="${href}"]`)).toBeVisible();
  await expect(page.locator('#ix, a[href^="https://ix-infra.com"]')).toHaveCount(0);
  await expect(page.getByText(/\bCTO\b|board member|\bday job\b/i)).toHaveCount(0);
  await expect(page.getByRole("main").locator("figcaption:visible")).toHaveCount(0);
});

async function expectNoteAligned(button) {
  await expect(button.locator(".token-note")).toBeInViewport({ ratio: 1 });
  const badge = await button.boundingBox();
  const arrow = await button.locator(".arrow").boundingBox();
  expect(arrow.x).toBeGreaterThan(badge.x + badge.width);
  expect(Math.abs(arrow.y + arrow.height / 2 - (badge.y + badge.height / 2))).toBeLessThan(1);
}

test("the Ix counter anchors the left on desktop and centers in the phone preview", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/");
  const header = page.getByRole("banner");
  const button = header.getByRole("link");
  await expect(button).toBeVisible();
  await expect(button).toHaveAccessibleDescription("save tokens");
  await expectNoteAligned(button);
  expect(Math.abs((await button.boundingBox()).x - (await header.boundingBox()).x)).toBeLessThan(1);

  await page.goto("/mobile-preview.html");
  const preview = page.locator("iframe");
  // Check the outer frame. Its scaled iframe can round a fraction of a pixel into the border.
  await expect(page.locator(".screen")).toBeInViewport({ ratio: 1 });
  const phone = preview.contentFrame();
  const counter = phone.getByRole("banner").getByRole("link");
  await expect(counter).toBeVisible();
  const metrics = await counter.evaluate(link => {
    const bounds = link.getBoundingClientRect();
    return [innerWidth, innerHeight, Math.round(bounds.left + bounds.width / 2)];
  });
  expect(metrics).toEqual([390, 844, 195]);
  await expect(phone.getByRole("navigation")).toBeInViewport({ ratio: .99 });
});

test("the mobile intro fills the first screen with profiles near the fold", async ({ page }) => {
  for (const viewport of [
    { width: 320, height: 568 },
    { width: 375, height: 667 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto("/");
    await page.evaluate(() => document.fonts.ready);
    await expect(page.getByRole("heading", { level: 1 })).toBeInViewport({ ratio: 1 });
    await expect(portrait(page)).toBeInViewport({ ratio: 0.9 });
    await expectNoteAligned(page.getByRole("banner").getByRole("link"));
    const top = await page.locator("#follow").evaluate((footer) => footer.getBoundingClientRect().top + scrollY);
    const message = `profiles start at ${top}px on ${viewport.width}×${viewport.height}`;
    expect(top, message).toBeGreaterThanOrEqual(viewport.height * 0.8);
    expect(top, message).toBeLessThanOrEqual(viewport.height * 1.02);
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
    const counter = page.getByRole("banner").getByRole("link");
    await expect(counter).toBeInViewport({ ratio: 1 });
    await expectNoteAligned(counter);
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
test("repository and profile links can receive visible focus in landscape", async ({
  page,
}) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  for (const href of externalLinks) {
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
  for (const href of externalLinks)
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
