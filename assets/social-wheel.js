const phones = matchMedia("(max-width: 740px) and (orientation: portrait) and (prefers-reduced-motion: no-preference)");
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
const step = 360 / links.length;
const startAngle = -(360 - step) / 2;
const clamp = n => Math.max(0, Math.min(1, n));
const lerp = (from, to, amount) => from + (to - from) * amount;

function enableWheel() {
  const controller = new AbortController();
  const { signal } = controller;
  footer.classList.add("wheel");
  let starts, radius, centerX, centerY, progress;
  let angle = startAngle;
  let scrollAngle = startAngle;
  let target = startAngle;
  let active = -1;
  let animation, lastScroll, drag;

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
      const dx = (x - starts[i].x) * spread;
      const dy = lerp(centerY, y, spread) - starts[i].y;
      const size = 1 + spread * (.34 + (i === index && progress > .55 ? .3 : 0));
      link.style.transform = `translate(${dx}px,${dy}px) scale(${size})`;
    });
    dial.style.transform = `translateY(${centerY}px) scale(${scale})`;
    rim.style.transform = `rotate(${angle}deg)`;
    const tick = angle - nearest * step;
    sector.style.transform = `rotate(${tick}deg)`;
    pointer.style.transform = `rotate(${-16 * (tick / (step / 2)) ** 5}deg)`;

    if (progress > .74 && index !== active) {
      active = index;
      profile.querySelector("span").textContent = links[index].textContent.trim();
      profile.href = links[index].href;
    } else if (progress <= .74 && active !== -1) {
      profile.removeAttribute("href");
      active = -1;
    }
  }

  function stop() {
    cancelAnimationFrame(animation);
    animation = null;
    lastScroll = null;
  }

  // A flick and a tap share the same deceleration and land on a whole sector.
  function coast(distance) {
    stop();
    const start = performance.now();
    const from = angle;
    target = Math.round((from + distance) / step) * step;
    const duration = 220 + Math.min(1800, Math.abs(target - from) * 2.6);
    function frame(now) {
      const t = clamp((now - start) / duration);
      angle = lerp(from, target, 1 - (1 - t) ** 3);
      paint();
      if (t < 1) animation = requestAnimationFrame(frame);
      else if (active !== -1) status.textContent = profile.textContent.trim();
    }
    animation = requestAnimationFrame(frame);
  }

  // A fast swipe or a single mouse-wheel notch can cover several sectors
  // in one event. Follow it with a little momentum before snapping.
  function followScroll(delta) {
    if (lastScroll == null) {
      stop();
      target = angle;
      let previous = performance.now();
      function follow(now) {
        const elapsed = Math.max(0, now - previous);
        previous = now;
        angle = lerp(angle, target, 1 - Math.exp(-elapsed / 75));
        paint();
        if (now - lastScroll > 100 && Math.abs(angle - target) < 1) {
          coast(target - angle);
        } else animation = requestAnimationFrame(follow);
      }
      animation = requestAnimationFrame(follow);
    }
    lastScroll = performance.now();
    target += delta;
  }

  function scroll() {
    const top = footer.getBoundingClientRect().top;
    const height = stage.offsetHeight;
    const start = Math.min(footer.offsetTop, height - row.offsetHeight);
    progress = clamp(1 - top / start);
    const turns = clamp(-top / (footer.offsetHeight - height));
    const ready = progress >= .52;
    const next = startAngle * (1 - clamp((progress - .46) / .54)) + 360 * turns;
    if (ready) {
      followScroll(next - scrollAngle);
    } else {
      stop();
      drag = null;
      // Unwind a manual spin before the ring unfolds back into the row.
      const delta = (angle - next) % 360;
      angle = next + (delta - Math.round(delta / 360) * 360) * clamp((progress - .36) / .16);
    }
    scrollAngle = next;
    centerY = lerp(starts[0].y, height * .58, 1 - (1 - progress) ** 1.45);
    openWheel.hidden = progress > .04;
    stage.classList.toggle("ready", ready);
    stage.classList.toggle("pinned", top <= 1);
    stage.classList.toggle("show-name", progress > .74);
    dial.inert = !ready;
    dial.style.opacity = clamp((progress - .35) / .22);
    selection.style.opacity = clamp((progress - .74) / .22);
    paint();
  }

  function measure() {
    centerX = stage.clientWidth / 2;
    radius = dial.offsetWidth * .287;
    starts = links.map(link => ({
      x: link.offsetLeft + link.offsetWidth / 2,
      y: link.offsetTop + link.offsetHeight / 2,
    }));
    scroll();
  }

  const observer = new ResizeObserver(measure);
  [stage, row, dial].forEach(element => observer.observe(element));
  measure();
  window.addEventListener("scroll", scroll, { signal, passive: true });
  openWheel.addEventListener("click", () => footer.scrollIntoView({ behavior: "smooth" }), { signal });
  spin.addEventListener("click", () => {
    const jumps = 1 + Math.floor(Math.random() * (links.length - 1));
    coast(360 + jumps * step);
  }, { signal });

  // Continue turning with a mouse wheel at the bottom. Scrolling up always
  // returns to the portrait, even with the cursor directly over the dial.
  stage.addEventListener("wheel", event => {
    if (event.deltaY <= 0 || event.ctrlKey || footer.getBoundingClientRect().bottom > innerHeight + 1) return;
    followScroll(Math.min(event.deltaY * (event.deltaMode ? 18 : .55), 120));
  }, { signal, passive: true });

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
    if (profile.contains(event.target)) stop();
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
    const position = bearing(event);
    const delta = (position - drag.angle + 540) % 360 - 180;
    if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) > 7) dragged = true;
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
    stage.classList.remove("ready", "show-name", "pinned");
    profile.removeAttribute("href");
    links.forEach(link => link.style.removeProperty("transform"));
  };
}

let disableWheel;
function syncWheel() {
  disableWheel?.();
  if (phones.matches) disableWheel = enableWheel();
}
phones.addEventListener("change", syncWheel);
syncWheel();
