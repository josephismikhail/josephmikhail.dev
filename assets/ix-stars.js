const repo = document.getElementById("ix-repo");
const counter = document.getElementById("star-count");
const key = "stars:" + repo.pathname;
const ttl = 10 * 60 * 1000;

function show({ count, checked }) {
  counter.textContent = count.toLocaleString("en-US");
  counter.title = "GitHub stars as of " + new Date(checked).toLocaleString();
}

async function refresh() {
  try {
    const cached = JSON.parse(localStorage.getItem(key));
    if (Number.isSafeInteger(cached?.count) && cached.count >= 0 && Number.isFinite(cached.checked)) {
      show(cached);
      if (Date.now() - cached.checked < ttl) return;
    }
  } catch {
    // A visitor can block site storage and still get a fresh count.
  }

  try {
    const response = await fetch("https://api.github.com/repos" + repo.pathname, {
      referrerPolicy: "no-referrer",
    });
    if (!response.ok) return;
    const { stargazers_count: count } = await response.json();
    if (!Number.isSafeInteger(count) || count < 0) return;
    const snapshot = { count, checked: Date.now() };
    show(snapshot);
    localStorage.setItem(key, JSON.stringify(snapshot));
  } catch {
    // Keep the last verified count and the working link while offline.
  }
}

refresh();
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) refresh();
});
