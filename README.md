# Joey Mikhail

A static personal site built around Joey’s ink portrait, name and six profile links. The homepage, Kartr signup and phone preview all run from the repository root on GitHub Pages.

## Local development

Use Node 24 or later.

```sh
npm ci
npm run dev -- --port 5173
```

- Homepage at `http://127.0.0.1:5173/`
- Phone preview at `http://127.0.0.1:5173/mobile-preview.html`
- Kartr signup at `http://127.0.0.1:5173/kartr/`

The phone preview scales the frame to fit the window while keeping the homepage viewport at 390 × 844. The Playwright mobile projects also emulate mobile browser and touch behavior.

## Artwork

The homepage pairs the handwritten lead-in from Joey’s original artwork with custom SVG lettering and the ink portrait. On portrait screens the artwork stacks above a single row of social icons. The full portrait remains in the favicon and touch icon.

The artwork lives in `assets/ink/`. The site serves Inter locally, with its license in `assets/`.

## Ix stars

The header links to the public Ix repository. `assets/ix-stars.js` reads the star count from GitHub on load and when the tab becomes visible, reusing a local result for ten minutes. If GitHub is unavailable, the link shows the most recent count from that browser or the dated snapshot in `index.html`. The profile links and artwork work without JavaScript.

## Validation

```sh
npm run build
npx playwright install chromium firefox webkit
npm test
```

GitHub Actions runs Chromium, Firefox, WebKit, Edge, Android Chrome, iPhone Safari and iPad projects. The Edge project requires Microsoft Edge. When upgrading Playwright, match the CI container tag to the version in the lockfile.

The test server serves the source as plain static files on port 4173. Coverage includes keyboard access, responsive sizing, delayed images and fonts, accessibility, missing pages, and the Kartr form. Tests mock signup submissions. The stable aggregate CI check is `All browser checks`.

`npm run build` also creates a portable copy of the site in `dist/`.
