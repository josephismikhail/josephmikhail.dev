import { test, expect } from "@playwright/test";

test.skip(({ browserName, isMobile }) => browserName !== "chromium" || !isMobile,
  "Native touch gestures via CDP require the mobile Chrome project.");
test.use({ reducedMotion: "no-preference" });

test.beforeEach(async ({ page }) => {
  await page.route("https://api.github.com/**", route => route.abort());
  await page.goto("/");
  await page.evaluate(() => {
    document.addEventListener("click", event => {
      const control = event.target.closest("a, button");
      if (control && !event.defaultPrevented) document.body.dataset.activated = control.tagName;
      event.preventDefault();
    });
  });
});

async function openWheel(page, block = "start") {
  await page.locator("#follow").evaluate((footer, block) => footer.scrollIntoView({ block }), block);
  await expect(page.getByRole("status")).toHaveText(/\S/);
}

// Native touch input exercises the browser's scrolling and pointer cancellation.
async function drag(page, { x, y }, dx, dy) {
  const cdp = await page.context().newCDPSession(page);
  const send = (type, touchPoints) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints });
  await send("touchStart", [{ x, y }]);
  for (let i = 1; i <= 8; i++) {
    await send("touchMove", [{ x: x + dx * i / 8, y: y + dy * i / 8 }]);
  }
  return async () => {
    await send("touchEnd", []);
    await cdp.detach();
  };
}

test("swiping down from the hub scrolls back to the portrait without pressing Spin", async ({ page }) => {
  await openWheel(page);
  const hub = await page.getByRole("button", { name: /spin/i }).boundingBox();
  const release = await drag(page, { x: hub.x + hub.width / 2, y: hub.y + hub.height / 2 }, 0, 220);
  await release();
  await expect(page.getByRole("img", { name: /portrait/i })).toBeInViewport({ ratio: .2 });
  await expect(page.locator("body")).not.toHaveAttribute("data-activated");
});

test("dragging the top logo sideways turns the wheel without opening the profile", async ({ page }) => {
  await openWheel(page);
  const selection = page.locator(".selection a");
  const href = await selection.getAttribute("href");
  const logo = await page.locator(`.profiles a[href="${href}"]`).boundingBox();
  const release = await drag(page, { x: logo.x + logo.width / 2, y: logo.y + logo.height / 2 }, 130, 0);
  await expect(selection).not.toHaveAttribute("href", href);
  await release();
  await expect(page.locator("body")).not.toHaveAttribute("data-activated");
});

test("a swipe starting just before the page end still advances the wheel", async ({ page }) => {
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight - innerHeight - 8));
  const result = page.getByRole("status");
  await expect(result).toHaveText(/\S/);
  const first = await result.textContent();
  const hub = await page.getByRole("button", { name: /spin/i }).boundingBox();
  const release = await drag(page, { x: hub.x + hub.width / 2, y: hub.y + hub.height / 2 }, 0, -120);
  await release();
  await expect(result).not.toHaveText(first);
  await expect(result).toHaveText(/\S/);
  await expect(page.locator("body")).not.toHaveAttribute("data-activated");
});

test("short swipes on the selected name accumulate across snaps without following the link", async ({ page }) => {
  await openWheel(page, "end");
  const selection = page.locator(".selection a");
  const href = await selection.getAttribute("href");
  const box = await selection.boundingBox();
  const center = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const result = page.getByRole("status");
  const first = await result.textContent();
  const logo = page.locator(`.profiles a[href="${href}"]`);
  const logoX = async () => (await logo.boundingBox()).x;
  const start = await logoX();

  // One short swipe moves less than half a sector, then settles back.
  const release = await drag(page, center, 0, -30);
  await release();
  await expect.poll(logoX).toBeGreaterThan(start + 4);
  await expect.poll(logoX).toBeCloseTo(start, 1);
  await expect(selection).toHaveAttribute("href", href);
  await expect(result).toHaveText(first);

  const releaseAgain = await drag(page, center, 0, -30);
  await releaseAgain();
  await expect(result).not.toHaveText(first);
  await expect(selection).not.toHaveAttribute("href", href);
  await expect(page.locator("body")).not.toHaveAttribute("data-activated");
});

test("upward swipes keep turning the pinned wheel at the page end, then a downward swipe scrolls back", async ({ page }) => {
  await openWheel(page, "end");
  const end = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  const dial = page.locator(".dial");
  const box = await dial.boundingBox();
  const center = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const background = { x: 40, y: page.viewportSize().height - 60 };
  const rim = { x: center.x + box.width * .4, y: center.y };
  const result = page.getByRole("status");

  for (const start of [center, background, rim, center]) {
    const previous = await result.textContent();
    const release = await drag(page, start, 0, -120);
    expect(Math.abs((await dial.boundingBox()).y - box.y)).toBeLessThan(2);
    await release();
    await expect(result).not.toHaveText(previous);
    await expect(result).toHaveText(/\S/);
    await expect(page.locator(".selection a")).toHaveText(await result.textContent());
    expect(Math.abs(await page.evaluate(() => scrollY) - end)).toBeLessThan(2);
  }

  const release = await drag(page, center, 0, 220);
  await release();
  await expect.poll(() => page.evaluate(() => scrollY)).toBeLessThan(end - 80);
  await expect(page.locator("body")).not.toHaveAttribute("data-activated");
});
