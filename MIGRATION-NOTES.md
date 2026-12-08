# Migration notes: standard stack (issue #7)

Stack migration of paneron.org from **React 16 + react-static 7** to the network
standard stack: **Astro 7 (static) · Vite 8 · Vue islands · Tailwind 4**.
This is a stack migration, not a redesign: URLs, content, visual design, and SEO
metadata are equivalent before and after.

## Old → new mapping

| Old (React 16 + react-static 7) | New (Astro 7 + Vite 8) | Notes |
|---|---|---|
| `static.config.js` (`getRoutes`) | `src/pages/index.astro` | Single route `/`; file-based routing |
| `src/index.tsx`, `src/App.tsx` + `@riboseinc/paneron-website-common` `makeApp`/`renderApp` | `src/layouts/BaseLayout.astro` + `src/components/TopBar.astro` | HTML shell, SEO head, zero-FOUC theme init; shared-lib chrome (top bar) re-implemented as static Astro + CSS |
| `src/containers/Home.tsx` | `src/pages/index.astro` | Page shell + island |
| `src/common/Release.tsx` (context provider, OS detection) + `Release` subcomponent | `src/components/ReleaseCard.vue` (`client:visible` island) | OS-specific download button + release notes |
| `src/discoverReleases.ts`, `src/processRelease.ts` (Octokit) | `src/lib/discover-releases.ts` (plain `fetch`, runs at build) | Same data source (`paneron/paneron` releases, top 2, first Markdown block → HTML via `marked`); `GITHUB_TOKEN` used if present |
| `src/releases.ts`, `src/types.ts`, `src/constants.ts` | `src/lib/releases.ts` | Client-safe helpers/types |
| `@emotion/*`, `@riboseinc/paneron-website-common` styling | `src/styles/global.css` (Tailwind 4 + `@layer base` parity CSS) | Exact colors/gradients carried over from the emotion output |
| `react-static-plugin-sitemap` → `dist/sitemap.xml` | `public/sitemap.xml` (preserved URL) + `@astrojs/sitemap` | See "URLs" below |
| `react-static-plugin-emotion` inline styles | bundled `dist/_astro/*.css` | |
| `yarn compile && yarn build` (Node 14, yarn) | `npm ci && npm run build` (Node 24, npm) | `compile` step gone (no code splitting step needed) |
| — | `src/content.config.ts` + `src/content/posts/` | Content-collection groundwork for the `newsmlg2` spoke emission (issue #6) |

## Island hydration budget

| Component | Directive | Why |
|---|---|---|
| `ThemeToggle.vue` (in `TopBar.astro`) | `client:load` | Theme control must work at first paint |
| `ReleaseCard.vue` | `client:visible` | Main interactive widget; static HTML shows the generic download button (same as the old SSR output), hydration upgrades to the OS-specific link |
| Everything else (top bar links, page title, 404 page) | none | Rendered to static HTML |

SSR/hydration parity notes:

- The pre-migration SSR output rendered the **generic** `Download Paneron Desktop`
  button (user agent detection happens client-side); the island preserves this.
- Date strings (`formatRelative` + `MMMM yyyy`) are computed at build and passed
  as props (identical server/client initial render), then the relative label is
  refreshed `onMounted` — matching the old post-hydration behavior.
- FontAwesome glyphs (`faDownload`, `faGithub`) are inlined as SVG paths (same
  glyph outlines the old bundle rendered) — no icon dependency.

## Theming

- Light theme = exact pre-migration values: body gradient
  `linear-gradient(157deg, rgb(88,98,110), rgb(123,129,136))`, white cards,
  `#444` labels, `rgb(73,85,99)` links, `#495563` primary.
- Dark theme is **new** (acceptance requires light + dark): darker gradient, dark
  card `#262b32`, light text/links (see `[data-theme="dark"]` in
  `src/styles/global.css`).
- Zero-FOUC: inline `<script is:inline>` in `<head>` reads `localStorage`
  (`paneron-theme`, fallback `prefers-color-scheme`) and sets `data-theme` on
  `<html>` before first paint. The toggle island persists changes.
- Tailwind 4 via `@tailwindcss/vite`; tokens in `@theme`, parity styles and
  theme variables in `@layer base`; utilities available but used sparingly.

## URLs

- `/` — preserved, equivalent content.
- `/sitemap.xml` — preserved via `public/sitemap.xml`. Content normalized: the
  old plugin emitted a spec-invalid relative `<loc>/</loc>`; now a valid absolute
  `<loc>https://www.paneron.org/</loc>`.
- `/sitemap-index.xml` + `/sitemap-0.xml` — new (`@astrojs/sitemap`); only
  exists in the Astro build, useful as a "new build is live" proof.
- `/robots.txt` — new, points at the sitemap index (site previously had none).
- `404.html` — new real 404 page (old build had none; GitHub Pages served its
  default 404 page with the same 404 status).

## SEO parity

Pre-migration head had exactly: `<title>Paneron</title>`, charset, viewport,
X-UA-Compatible. All preserved. Added (documented additions, nothing removed):
`meta description`, `rel=canonical` (`https://www.paneron.org/`, needed for the
newsmlg2 hub attribution in issue #6). No OG/Twitter/JSON-LD existed before;
none invented. No analytics existed before; none added.

## Acceptance evidence

Zero-dependency suite in `tests/acceptance/run.mjs` (runs on a bare CI runner):

| Check | Baseline (live site, `--routes-only`) | Migrated build |
|---|---|---|
| Route `/` 200 + content markers + title | PASS | PASS |
| 404 status for unknown path | PASS (status only) | PASS (+ serves `dist/404.html`) |
| `/sitemap.xml` preserved | n/a | PASS |
| `/sitemap-index.xml` present (new build proof) | n/a | PASS |
| Theme toggle in `<header>` | n/a (no theme system before) | PASS |
| Dark CSS selectors in built output | n/a (no dark mode before) | PASS |
| `npm run build` green | n/a | PASS |
| No committed build output | — | PASS |

Content markers are derived from the pre-migration site's own output
(`Paneron aims to simplify collaborative structured data editing.`, `Download
Paneron Desktop`, `Read all release notes`, `Extensions`), so the suite passes
on baseline and must pass unchanged on the migrated site.

Browser smoke test (hydration): the island upgrades the button to
`Download Paneron Desktop for macOS` → `paneron-desktop-<ver>.dmg` asset URL,
theme toggle flips `data-theme`, persists across reload, and
`prefers-color-scheme: dark` defaults to dark in a fresh profile.

## Build & CI

- `build_deploy.yml`: `yarn compile && yarn build` (Node 14) → `npm ci` &&
  `npm run build` (Node 24); `GITHUB_TOKEN` passed to the build for the GitHub
  releases fetch (avoids API rate-limit flakes). Everything else (schedule,
  Pages setup, artifact upload, deploy job) unchanged. `keep-alive.yaml` untouched.
- `ci.yml` (new): PR workflow running `node tests/acceptance/run.mjs`.
- `yarn.lock` → `package-lock.json`; `dist/`, `.astro/`, `node_modules/` gitignored.

## Follow-ups

- **newsmlg2 spoke emission** (issue #6): add `spoke.yaml` + `scripts/emit-newsml.mjs`
  over `src/content/posts/` (typed, dated frontmatter is already in place).
- Optional: Pagefind/search (acceptance lists it as optional).
- Optional: `astro check` in CI once there is more TS surface.
