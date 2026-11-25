# Joey Mikhail

A static personal site built around Joey’s ink portrait, hand-lettered name and drawings. The homepage, Kartr signup and phone preview all run from the repository root on GitHub Pages.

## Local development

Use Node 24 or later.

```sh
npm ci
npm run dev -- --port 5173
```

- Homepage at `http://127.0.0.1:5173/`
- Phone preview at `http://127.0.0.1:5173/mobile-preview.html`
- Kartr signup at `http://127.0.0.1:5173/kartr/`

The phone preview displays the live homepage in a 390 × 844 iframe. The Playwright mobile projects also emulate mobile browser and touch behavior.

## Artwork

The opening arranges Joey’s original portrait and lettering among separate drawings from his November 2026 branding folder. The layout changes with the screen shape. On phones the header and illustration together fill the small viewport. The Arsenal shield is a separate crop of the illustrated crest from the first redesign. All other drawings come from the supplied originals.

The web artwork lives in `assets/ink/`. The header thumbnail and multi-size favicon show Joey’s full portrait. The site serves Inter locally, with its license in `assets/`.

## Validation

```sh
npm run build
npx playwright install chromium firefox webkit
npm test
```

GitHub Actions runs Chromium, Firefox, WebKit, Edge, Android Chrome, iPhone Safari and iPad projects. The Edge project requires Microsoft Edge. When upgrading Playwright, match the CI container tag to the version in the lockfile.

The test server serves the source as plain static files on port 4173. Coverage includes keyboard access, responsive sizing, delayed images and fonts, accessibility, missing pages, and the Kartr form. Tests mock signup submissions. The stable aggregate CI check is `All browser checks`.

`npm run build` also creates a portable copy of the site in `dist/`.
