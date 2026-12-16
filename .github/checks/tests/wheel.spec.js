import { test, expect } from "@playwright/test";

const phone = { width: 390, height: 844 };
const profiles = page => page.locator("#follow .profiles a");
const spin = page => page.getByRole("button", { name: /spin/i });

test.beforeEach(async ({ page }) => {
  await page.route("https://api.github.com/**", route => route.abort());
  await page.goto("/");
});

function positions(page) {
  return profiles(page).evaluateAll(links => links.map(link => {
    const box = link.getBoundingClientRect();
    return { href: link.href, x: box.x + box.width / 2, y: box.y + box.height / 2 };
  }));
}

async function expectRow(page) {
  await expect(profiles(page)).toHaveCount(6);
  await expect.poll(async () => {
    const ys = (await positions(page)).map(point => point.y);
    return Math.max(...ys) - Math.min(...ys);
  }).toBeLessThan(2);
  await expect(spin(page)).toBeHidden();
}

async function scrollToEnd(page) {
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
}

async function topProfile(page) {
  return (await positions(page)).sort((a, b) => a.y - b.y)[0];
}

test.describe("scrolling the wheel", () => {
  test.use({ viewport: phone, reducedMotion: "no-preference" });
  test("the chevron reveals the wheel and further scrolling changes the selected link", async ({ page }) => {
    await page.getByRole("button", { name: "Show social wheel" }).click();
    const result = page.getByRole("status");
    await expect(result).toHaveText(/\S/);
    const first = await result.textContent();
    await page.evaluate(() => window.scrollBy(0, innerHeight * .1));
    await expect(result).not.toHaveText(first);
    await expect(page.locator(".selection a")).toHaveAttribute("href", (await topProfile(page)).href);
  });
});

test.describe("phone social wheel", () => {
  test.use({ viewport: phone, reducedMotion: "no-preference" });

  test.beforeEach(async ({ page }) => {
    await expectRow(page);
    const hrefs = (await positions(page)).map(point => point.href);
    await scrollToEnd(page);
    await expect(spin(page)).toBeInViewport();
    await expect(page.getByRole("status")).toHaveText(/\S/);
    const points = await positions(page);
    expect(points.map(point => point.href)).toEqual(hrefs);
    const hub = await spin(page).boundingBox();
    const radii = points.map(point =>
      Math.hypot(point.x - hub.x - hub.width / 2, point.y - hub.y - hub.height / 2));
    expect(Math.min(...radii)).toBeGreaterThan(60);
    expect(Math.min(...radii) / Math.max(...radii)).toBeGreaterThan(0.85);
  });

  test("the center button spins the profiles and scrolling back restores the row", async ({ page }) => {
    const start = await topProfile(page);
    const initial = await page.getByRole("status").textContent();
    await spin(page).click();
    await expect(page.getByRole("status")).not.toHaveText(initial);
    const end = await topProfile(page);
    expect(end.href).not.toBe(start.href);
    await expect(page.locator(".selection a")).toHaveAttribute("href", end.href);
    await page.evaluate(() => window.scrollTo(0, 0));
    await expectRow(page);
  });

  test("dragging a profile around the wheel rotates the links", async ({ page }) => {
    const start = await topProfile(page);
    const hub = await spin(page).boundingBox();
    const x = hub.x + hub.width / 2;
    const y = hub.y + hub.height / 2;
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(x + (y - start.y), y, { steps: 12 });
    await expect.poll(async () => (await topProfile(page)).href).not.toBe(start.href);
    await page.mouse.up();
  });

  test("a straight swipe does not open a link, but a tap still can", async ({ page, hasTouch }) => {
    const { x, y, href } = await topProfile(page);
    await page.evaluate(() => {
      document.addEventListener("click", event => {
        const link = event.target.closest("a");
        if (!event.defaultPrevented && link) document.body.dataset.opened = link.href;
        event.preventDefault();
      });
    });
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y + 40, { steps: 6 });
    await page.mouse.up();
    const body = page.locator("body");
    await expect(body).not.toHaveAttribute("data-opened");
    if (hasTouch) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
    await expect(body).toHaveAttribute("data-opened", href);
  });
});

for (const [mode, options] of [
  ["desktop", { viewport: { width: 1280, height: 800 } }],
  ["reduced motion", { viewport: phone, reducedMotion: "reduce" }],
  ["without JavaScript", { viewport: phone, javaScriptEnabled: false }],
]) {
  test.describe(mode, () => {
    test.use(options);
    test("the social links stay in a row after scrolling", async ({ page }) => {
      await scrollToEnd(page);
      await expectRow(page);
      for (const link of await profiles(page).all()) await expect(link).toBeInViewport();
    });
  });
}
