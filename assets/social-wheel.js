const motion = matchMedia("(prefers-reduced-motion: no-preference)");
const wide = matchMedia("(min-width: 500px) and (orientation: landscape)");
const footer = document.querySelector("#follow");
const stage = footer.querySelector(".wheel-stage");
const row = stage.querySelector(".profiles");
const links = [...row.querySelectorAll("a")];
const dial = stage.querySelector(".dial");
const rim = dial.querySelector(".rim");
const sector = dial.querySelector(".sector");
const pointer = dial.querySelector(".pointer");
const spin = dial.querySelector("button");
const openWheel = stage.querySelector(".open-wheel");
const selection = stage.querySelector(".selection");
const profile = selection.querySelector("a");
const status = stage.querySelector("[role=status]");
// The illustrated rim and highlighted wedge are drawn for six profiles.
const step = 360 / links.length;
const startAngle = -(360 - step) / 2;
const clamp = n => Math.max(0, Math.min(1, n));
const lerp = (from, to, amount) => from + (to - from) * amount;

function enableWheel() {
  const controller = new AbortController();
  const { signal } = controller;
  footer.classList.add("wheel");
  let starts, radius, centerX, centerY, progress, logoScale, showCaption, travel;
  let angle = startAngle;
  let scrollAngle = startAngle;
  let scrollTarget;
  let active = -1;
  let animation, lastScroll, drag;
  let focusSpin = false;

  // Move the original links from their flex positions into an arc, then turn
  // the finished ring. Keep the glyphs upright as the pen strokes rotate.
  function paint() {
    const form = clamp(progress / .46);
    const spread = form * form * (3 - 2 * form);
    const scale = .56 + .44 * clamp(progress / .76);
    const nearest = Math.round(angle / step);
    const index = ((-nearest % links.length) + links.length) % links.length;

    links.forEach((link, i) => {
      const radians = (angle + i * step) * Math.PI / 180;
      const x = centerX + Math.sin(radians) * radius * scale;
      const y = centerY - Math.cos(radians) * radius * scale;
      // Separate vertically before the two outer links swing inward.
      const dx = (x - starts[i].x) * spread ** 2;
      const dy = lerp(centerY, y, Math.sqrt(spread)) - starts[i].y;
      const size = lerp(1, logoScale * (i === index && progress > .55 ? 1.22 : 1), spread);
      link.style.transform = `translate(${dx}px,${dy}px) scale(${size})`;
    });
    dial.style.transform = `translateY(${centerY}px) scale(${scale})`;
    rim.style.transform = `rotate(${angle}deg)`;
    const tick = angle - nearest * step;
    sector.style.transform = `rotate(${tick}deg)`;
    pointer.style.transform = `rotate(${-16 * (tick / (step / 2)) ** 5}deg)`;

    if (showCaption && index !== active) {
      active = index;
      profile.querySelector("span").textContent = links[index].textContent.trim();
      profile.href = links[index].href;
    } else if (!showCaption && active !== -1) {
      profile.removeAttribute("href");
      status.textContent = "";
      active = -1;
    }
  }

  function stop() {
    cancelAnimationFrame(animation);
    animation = null;
    lastScroll = null;
  }

  // A flick and a tap share the same deceleration and land on a whole sector.
  function coast(distance, fromScroll = false) {
    stop();
    const start = performance.now();
    const from = angle;
    const target = Math.round((from + distance) / step) * step;
    if (!fromScroll) scrollTarget = null;
    const duration = 220 + Math.min(1800, Math.abs(target - from) * 2.6);
    function frame(now) {
      const t = clamp((now - start) / duration);
      angle = lerp(from, target, 1 - (1 - t) ** 3);
      paint();
      if (t < 1) animation = requestAnimationFrame(frame);
      else {
        animation = null;
        if (active !== -1) status.textContent = profile.textContent.trim();
      }
    }
    animation = requestAnimationFrame(frame);
  }

  // A fast swipe or a single mouse-wheel notch can cover several sectors
  // in one event. Follow it with a little momentum before snapping.
  function followScroll(delta) {
    if (lastScroll == null) {
      stop();
      // Keep the fractional sector across pauses so small scrolls add up.
      scrollTarget ??= angle;
      let previous = performance.now();
      function follow(now) {
        const elapsed = Math.max(0, now - previous);
        previous = now;
        angle = lerp(angle, scrollTarget, 1 - Math.exp(-elapsed / 75));
        paint();
        if (now - lastScroll > 100 && Math.abs(angle - scrollTarget) < 1) {
          coast(scrollTarget - angle, true);
        } else animation = requestAnimationFrame(follow);
      }
      animation = requestAnimationFrame(follow);
    }
    lastScroll = performance.now();
    scrollTarget += delta;
  }

  function scroll() {
    const top = footer.getBoundingClientRect().top;
    const height = stage.offsetHeight;
    const start = Math.min(footer.offsetTop, height - row.offsetHeight);
    progress = clamp(1 - top / start);
    const turns = clamp(-top / travel);
    const ready = progress >= .52;
    const next = startAngle * (1 - clamp((progress - .46) / .54)) + 360 * turns;
    if (ready) {
      followScroll(next - scrollAngle);
    } else {
      stop();
      scrollTarget = null;
      drag = null;
      // Unwind a manual spin before the ring unfolds back into the row.
      const delta = (angle - scrollAngle) % 360;
      angle = next + (delta - Math.round(delta / 360) * 360) * clamp((progress - .36) / .16);
    }
    scrollAngle = next;
    const finalY = height * (wide.matches ? .52 : .58);
    centerY = lerp(starts[0].y, finalY, 1 - (1 - progress) ** 1.45);
    row.style.setProperty("--labels", clamp(1 - progress / .2));
    openWheel.hidden = progress > .04;
    stage.classList.toggle("ready", ready);
    showCaption = wide.matches ? ready : progress >= .76;
    stage.classList.toggle("show-name", showCaption);
    dial.inert = !ready;
    dial.style.opacity = clamp((progress - .35) / .17);
    selection.style.transform = `translateY(${centerY - finalY}px)`;
    paint();
    if (focusSpin && ready) {
      spin.focus({ preventScroll: true });
      focusSpin = false;
    }
  }

  function measure() {
    travel = Math.max(1, footer.offsetHeight - stage.offsetHeight);
    centerX = dial.offsetLeft;
    radius = dial.offsetWidth * .287;
    const iconWidth = links[0].querySelector("svg").clientWidth;
    logoScale = wide.matches && iconWidth ? Math.max(1.34, dial.offsetWidth * .082 / iconWidth) : 1.34;
    starts = links.map(link => ({
      x: link.offsetLeft + link.offsetWidth / 2,
      y: link.offsetTop + link.offsetHeight / 2,
    }));
    scroll();
  }

  const observer = new ResizeObserver(measure);
  [stage, row, dial, ...links].forEach(element => observer.observe(element));
  measure();
  window.addEventListener("scroll", scroll, { signal, passive: true });
  openWheel.addEventListener("click", event => {
    focusSpin = event.detail === 0;
    footer.scrollIntoView({ behavior: focusSpin ? "instant" : "smooth" });
  }, { signal });
  spin.addEventListener("click", () => {
    const jumps = 1 + Math.floor(Math.random() * (links.length - 1));
    coast(360 + jumps * step);
  }, { signal });

  // Native scrolling turns the dial up to the page boundary. Apply the
  // unused part of the last wheel event too, even a few pixels from the end.
  const remaining = () => {
    const distance = footer.getBoundingClientRect().bottom - innerHeight;
    return distance > 1 ? distance : 0;
  };
  stage.addEventListener("wheel", event => {
    if (event.deltaY <= 0 || event.ctrlKey) return;
    const unit = event.deltaMode === 1 ? 18 : event.deltaMode === 2 ? innerHeight : 1;
    const extra = event.deltaY * unit - remaining();
    if (extra > 0) followScroll(Math.min(extra * .55, 120));
  }, { signal, passive: true });

  window.addEventListener("keydown", event => {
    if (event.key !== "ArrowDown" && event.key !== "PageDown") return;
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    if (remaining()) return;
    event.preventDefault();
    followScroll(step);
  }, { signal });

  // A touch gesture cannot reliably be claimed after native panning has
  // begun. Once pinned, handle upward swipes from the first move, and keep
  // downward swipes, horizontal drags and pinch-zoom available.
  let swipe;
  stage.addEventListener("touchstart", event => {
    swipe = null;
    if (event.touches.length !== 1 || window.visualViewport?.scale > 1 || footer.getBoundingClientRect().top > 1) return;
    const touch = event.touches[0];
    swipe = { x: touch.clientX, y: touch.clientY, turning: false };
  }, { signal, passive: true });
  stage.addEventListener("touchmove", event => {
    if (!swipe || event.touches.length !== 1 || !event.cancelable) return;
    const touch = event.touches[0];
    const dy = swipe.y - touch.clientY;
    if (!swipe.turning) {
      if (dy <= Math.abs(touch.clientX - swipe.x)) {
        swipe = null;
        return;
      }
      swipe.turning = true;
      drag = null;
      dragged = true;
    }
    event.preventDefault();
    swipe.y = touch.clientY;
    followScroll(dy * 360 / travel);
  }, { signal, passive: false });

  function bearing(event) {
    return Math.atan2(event.clientY - drag.y, event.clientX - drag.x) * 180 / Math.PI;
  }

  let dragged = false;
  stage.addEventListener("dragstart", event => event.preventDefault(), { signal });
  stage.addEventListener("click", event => {
    if (dragged && event.detail) event.preventDefault();
  }, { signal });
  stage.addEventListener("pointerdown", event => {
    dragged = false;
    if (profile.contains(event.target)) {
      // Freeze the pressed destination without discarding short swipes.
      if (animation) {
        const sameSector = scrollTarget != null && Math.round(scrollTarget / step) === Math.round(angle / step);
        coast(0, sameSector);
      }
      return;
    }
    if (dial.inert || !event.isPrimary || event.button !== 0 || event.target.closest("button")) return;
    const target = event.target.closest(".dial, .profiles a");
    if (!target) return;
    stop();
    const box = dial.getBoundingClientRect();
    drag = { x: box.x + box.width / 2, y: box.y + box.height / 2,
      id: event.pointerId, time: event.timeStamp, speed: 0, startX: event.clientX, startY: event.clientY };
    drag.angle = bearing(event);
    target.setPointerCapture(event.pointerId);
  }, { signal });

  stage.addEventListener("pointermove", event => {
    if (event.pointerId !== drag?.id) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (event.pointerType === "touch" && !dragged && Math.abs(dx) <= Math.abs(dy)) return;
    scrollTarget = null;
    const position = bearing(event);
    const delta = (position - drag.angle + 540) % 360 - 180;
    if (Math.hypot(dx, dy) > 7) dragged = true;
    drag.speed = lerp(drag.speed, delta / Math.max(8, event.timeStamp - drag.time), .45);
    drag.time = event.timeStamp;
    drag.angle = position;
    angle += delta;
    paint();
  }, { signal });

  function release(event) {
    if (event.pointerId !== drag?.id) return;
    const speed = dragged && event.type === "pointerup" && event.timeStamp - drag.time < 90 ? drag.speed : 0;
    coast(Math.max(-720, Math.min(720, speed * 240)));
    drag = null;
  }
  stage.addEventListener("pointerup", release, { signal });
  stage.addEventListener("pointercancel", release, { signal });

  return () => {
    stop();
    observer.disconnect();
    controller.abort();
    footer.classList.remove("wheel");
    stage.classList.remove("ready", "show-name");
    row.style.removeProperty("--labels");
    profile.removeAttribute("href");
    status.textContent = "";
    links.forEach(link => link.style.removeProperty("transform"));
  };
}

let disableWheel;
function syncWheel() {
  disableWheel?.();
  disableWheel = motion.matches && links.length === 6 ? enableWheel() : null;
}
motion.addEventListener("change", syncWheel);
syncWheel();
