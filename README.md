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

The name lettering, portrait icon, paper grain, laptop, Camry, Stratocaster and cannon come from Joey’s November 2026 branding artwork. Web assets live in `assets/ink/`. The favicon includes multiple sizes of the original portrait crop.

The large hero (`joey-hero.webp` and `joey-hero-small.webp`) is an ImageGen adaptation of that portrait, with dark ink, plum overspray and a sketched Arsenal crest.

<details>
<summary>Hero art prompt</summary>

Edit target: the supplied ink portrait of Joey. Create an identity-preserving editorial illustration for the right half of his personal website hero. Preserve his precise sidelong gaze, bald head, slightly skeptical expression, beard, proportions and detailed fine pen crosshatching. Keep his face on unpainted ivory paper. Enlarge the canvas around his bust into a wide 5:4 composition. Behind it, add a bold asymmetrical burst of dark near-black ink graffiti: two energetic broad dry-brush swipes angled upward, granular plum aerosol overspray, one or two drips, scraped white gestural marks. The slashes should feel like a handmade screen print or a skater's gig poster. Work a small but legible hand-inked modern Arsenal FC shield with the word Arsenal and right-facing cannon into the upper right margin, secondary to the portrait. Ink black T-shirt shoulders dissolve into staggered brush strokes across the bottom, no sharp rectangular crop. Leave a small plain white warm paper border on all sides, with every mark stopping inside the canvas; the print will be multiplied into a paper site background. Muted aubergine, graphite, black only, no red or other colors. Thoughtful coherent composition. No headings, signatures, random letters, dates, typography or word art other than the club name in the badge. No smiley face.

</details>

Inter and Patrick Hand are served locally. Their licenses are in `assets/`.

## Validation

```sh
npm run build
npx playwright install chromium firefox webkit
npm test
```

GitHub Actions runs Chromium, Firefox, WebKit, Edge, Android Chrome, iPhone Safari and iPad projects. The Edge project requires Microsoft Edge. When upgrading Playwright, match the CI container tag to the version in the lockfile.

The test server serves the source as plain static files on port 4173. Coverage includes keyboard access, responsive sizing, delayed images and fonts, accessibility, missing pages, and the Kartr form. Tests mock signup submissions. The stable aggregate CI check is `All browser checks`.

`npm run build` also creates a portable copy of the site in `dist/`.
