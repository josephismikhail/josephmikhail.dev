import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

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
  test("short scrolls accumulate even when the wheel settles between them", async ({ page }) => {
    await page.getByRole("button", { name: "Show social wheel" }).click();
    const result = page.getByRole("status");
    await expect(result).toHaveText(/\S/);
    const first = await result.textContent();
    // Each nudge moves less than half a sector. Wait for the first to
    // return to its original position before sending the second.
    const start = (await topProfile(page)).x;
    await page.evaluate(() => window.scrollBy(0, 30));
    await expect.poll(async () => (await topProfile(page)).x).toBeGreaterThan(start + 4);
    await expect.poll(async () => (await topProfile(page)).x).toBeCloseTo(start, 1);
    await page.evaluate(() => window.scrollBy(0, 30));
    await expect(result).not.toHaveText(first);
    await expect(page.locator(".selection a")).toHaveAttribute("href", (await topProfile(page)).href);
  });

  test("keyboard users can open the wheel and spin without hunting for focus", async ({ page }) => {
    await page.getByRole("button", { name: "Show social wheel" }).press("Enter");
    await expect(spin(page)).toBeFocused();
    const result = page.getByRole("status");
    await expect(result).toHaveText(/\S/);
    const first = await result.textContent();
    await page.keyboard.press("Space");
    await expect(result).not.toHaveText(first);
    await expect(spin(page)).toBeFocused();
  });

  test("the links and caption stay clear on a narrow phone with large type", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.addStyleTag({ content: ":root { font-size: 200% }" });
    const reveal = fraction => page.evaluate(p => {
      const row = document.querySelector(".profiles");
      window.scrollTo(0, document.querySelector("footer").offsetTop - (innerHeight - row.offsetHeight) * (1 - p));
    }, fraction);
    await reveal(.22);
    const logos = page.locator(".profiles svg");
    await expect.poll(async () => {
      const boxes = await logos.evaluateAll(icons => icons.map(icon => icon.getBoundingClientRect().toJSON()));
      return boxes[0].top - boxes[1].bottom;
    }).toBeGreaterThan(0);
    await reveal(.82);
    await expect(page.locator(".selection a")).toBeVisible();
    const name = await page.locator(".selection a").boundingBox();
    const pointer = await page.locator(".pointer").boundingBox();
    expect(name.y + name.height + 5).toBeLessThan(pointer.y);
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

  test("all six links are reachable while the wheel is open", async ({ page }) => {
    for (const link of await profiles(page).all()) {
      await link.focus();
      await expect(link).toBeFocused();
      // Transformed bounds are fractional, even when entirely in view.
      await expect(link).toBeInViewport({ ratio: .999 });
      await link.click({ trial: true });
    }
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    expect(results.violations).toEqual([]);
  });

  test("changing motion preferences mid-spin restores usable links and resets the wheel", async ({ page }) => {
    await spin(page).click();
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expectRow(page);
    await expect(page.locator(".selection a")).not.toHaveAttribute("href");
    await expect(page.locator("[role=status]")).toHaveText("");
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await expect(page.getByRole("button", { name: "Show social wheel" })).toBeInViewport();
    await scrollToEnd(page);
    await expect(page.getByRole("status")).toHaveText(/\S/);
    await expect(page.locator(".selection a")).toHaveAttribute("href", (await topProfile(page)).href);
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

test.describe("desktop social wheel", () => {
  test.use({ viewport: { width: 1280, height: 800 }, reducedMotion: "no-preference" });
  test("a scroll crossing the page end and subsequent keyboard input both turn the wheel", async ({ page, isMobile }) => {
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight - innerHeight - 8));
    const result = page.getByRole("status");
    await expect(result).toHaveText(/\S/);
    const initial = await result.textContent();
    if (isMobile) {
      await page.locator(".dial").dispatchEvent("wheel", { deltaY: 115 });
      await scrollToEnd(page);
    } else {
      await page.mouse.move(100, 400);
      await page.mouse.wheel(0, 115);
    }
    await expect(result).not.toHaveText(initial);
    const next = await result.textContent();
    // Some browsers leave a few pixels of physical scroll below the pinned
    // dial. Forward keys must still advance a whole sector there.
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight - innerHeight - 8));
    await page.keyboard.press("ArrowDown");
    await expect(result).not.toHaveText(next);
    const beforeBack = await page.evaluate(() => scrollY);
    await page.keyboard.press("ArrowUp");
    await expect.poll(() => page.evaluate(() => scrollY)).toBeLessThan(beforeBack - 1);
  });

  test("large text keeps six distinct icons and landscape phones keep the caption beside the wheel", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    const large = await page.addStyleTag({ content: ":root { font-size: 200% }" });
    for (const icon of await page.locator(".profiles svg").all()) {
      await expect(icon).toBeInViewport();
      expect((await icon.boundingBox()).width).toBeGreaterThanOrEqual(20);
    }
    await large.evaluate(style => style.remove());
    await scrollToEnd(page);
    await expect(page.getByRole("status")).toHaveText(/\S/);
    await spin(page).click();
    for (const viewport of [{ width: 568, height: 320 }, { width: 667, height: 375 }]) {
      await page.setViewportSize(viewport);
      await scrollToEnd(page);
      await expect(page.getByRole("status")).toHaveText(/\S/);
      await expect.poll(() => page.evaluate(() => {
        const caption = document.querySelector(".selection a").getBoundingClientRect();
        const dial = document.querySelector(".dial").getBoundingClientRect();
        return caption.right < dial.left && dial.right <= innerWidth && dial.bottom <= innerHeight;
      })).toBe(true);
      await expect(page.locator(".pointer")).toBeInViewport({ ratio: .99 });
      await spin(page).click({ trial: true });
    }
  });

  test("the labeled row becomes a wheel and keeps turning at the end", async ({ page, isMobile }) => {
    await expectRow(page);
    const label = profiles(page).first().locator("span");
    await expect(label).toBeVisible();
    await scrollToEnd(page);
    const result = page.getByRole("status");
    await expect(result).toHaveText(/\S/);
    const wheel = page.locator(".dial");
    const box = await wheel.boundingBox();
    const name = await page.locator(".selection a").boundingBox();
    expect(name.x + name.width).toBeLessThan(box.x);
    for (const link of await profiles(page).all()) {
      await expect(link).toHaveAccessibleName(/\S/);
      await link.click({ trial: true });
    }
    await page.mouse.move(150, 400);
    for (let i = 0; i < 3; i++) {
      const initial = await result.textContent();
      if (isMobile) await wheel.dispatchEvent("wheel", { deltaY: 115 });
      else await page.mouse.wheel(0, 115);
      await expect(result).not.toHaveText(initial);
      await expect(page.locator(".selection a")).toHaveAttribute("href", (await topProfile(page)).href);
      expect((await wheel.boundingBox()).y).toBeCloseTo(box.y, 0);
    }
    await page.evaluate(() => window.scrollTo(0, 0));
    await expectRow(page);
    await expect(label).toBeVisible();
  });
});

for (const [mode, options] of [
  ["desktop reduced motion", { viewport: { width: 1280, height: 800 }, reducedMotion: "reduce" }],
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
