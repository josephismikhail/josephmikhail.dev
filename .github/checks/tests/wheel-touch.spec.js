import { test, expect } from "@playwright/test";

test.skip(({ browserName, isMobile }) => browserName !== "chromium" || !isMobile,
  "Native touch gestures via CDP require the mobile Chrome project.");
test.use({ reducedMotion: "no-preference" });

test.beforeEach(async ({ page }) => {
  await page.route("https://api.github.com/**", route => route.abort());
  await page.goto("/");
  await page.locator("#follow").evaluate(footer => footer.scrollIntoView());
  await expect(page.getByRole("status")).toHaveText(/\S/);
  await page.evaluate(() => {
    document.addEventListener("click", event => {
      const control = event.target.closest("a, button");
      if (control && !event.defaultPrevented) document.body.dataset.activated = control.tagName;
      event.preventDefault();
    });
  });
});

// Native touch input exercises the browser's scrolling and pointer cancellation.
async function drag(page, { x, y }, dx, dy) {
  const cdp = await page.context().newCDPSession(page);
  const send = (type, touchPoints) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints });
  await send("touchStart", [{ x, y }]);
  for (let i = 1; i <= 8; i++) {
    await send("touchMove", [{ x: x + dx * i / 8, y: y + dy * i / 8 }]);
  }
  return () => send("touchEnd", []);
}

test("swiping down from the hub scrolls back to the portrait without pressing Spin", async ({ page }) => {
  const hub = await page.getByRole("button", { name: /spin/i }).boundingBox();
  const release = await drag(page, { x: hub.x + hub.width / 2, y: hub.y + hub.height / 2 }, 0, 220);
  await release();
  await expect(page.getByRole("img", { name: /portrait/i })).toBeInViewport({ ratio: .2 });
  await expect(page.locator("body")).not.toHaveAttribute("data-activated");
});

test("dragging the top logo sideways turns the wheel without opening the profile", async ({ page }) => {
  const selection = page.locator(".selection a");
  const href = await selection.getAttribute("href");
  const logo = await page.locator(`.profiles a[href="${href}"]`).boundingBox();
  const release = await drag(page, { x: logo.x + logo.width / 2, y: logo.y + logo.height / 2 }, 130, 0);
  await expect(selection).not.toHaveAttribute("href", href);
  await release();
  await expect(page.locator("body")).not.toHaveAttribute("data-activated");
});
