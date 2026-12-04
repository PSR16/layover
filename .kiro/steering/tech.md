---
inclusion: always
---
# Tech stack

- Build: Vite, TypeScript (ES modules). No UI framework. Imports keep the `.ts` extension (`import { x } from './x.ts'`).
- Map: Leaflet with OpenStreetMap tiles, restyled by CSS (pale in light mode, dark in dark mode). With `VITE_CARTO_API_KEY` set at build time, CARTO Positron and Dark Matter tiles are used instead (a free key is required since August 2026; never commit it). Keep the OpenStreetMap and CARTO attribution visible.
- CSS kits (pinned, no UI framework): `@fontsource-variable/inter` (Inter, latin subset, self-hosted in `src/styles/fonts.css`), `@radix-ui/colors` (slate, amber, red and violet steps copied into `tokens.css` as hex and checked against the package by `tests/styles-tokens.test.ts`), `open-props` (shadow tokens, `--elevation` is `--shadow-2`).
- Building data: Overpass API (OpenStreetMap). Handle timeouts, rate limits and empty results with a visible fallback.
- Types: `npm run typecheck` runs `tsc` in strict mode on `src/` and in lenient mode on `tools/` and `vite.config.ts`. Tests are not type-checked (they pass bad inputs on purpose); Vitest only transpiles them. Shared types live in `src/lib/types.ts`. Avoid `any`; the one exception is the config validator, which treats its input as untrusted.
- Tools in `tools/` run with `npx vite-node tools/<file>.ts`.
- Tests: Vitest for unit tests, fast-check for property-based tests. Run with `npm test`.

## Conventions
- Pure logic lives in `src/lib` and never touches the DOM, `window`, `document` or the network. Pass data in, return data out, so it is testable without a browser.
- DOM, Leaflet and fetch code lives outside `src/lib` (views, map, API modules).
- Escape all data (API results, user input, sample data) before inserting it into HTML. Prefer `textContent` and DOM APIs; if building HTML strings, use a shared `escapeHtml` helper.
- Risk factors and weights follow `research.md` (evidence IDs in comments).
- Controls are at least 44px tall and wide.
- Never commit `.env` files or keys.

## Quality gates
- Git hooks (Husky): pre-commit runs lint-staged (ESLint, Prettier, secretlint) and `npm test`; commit-msg runs commitlint; pre-push runs `npm run check`. Never bypass with `--no-verify`.
- Readability limits are ESLint errors: complexity 8, cognitive complexity 10, depth 3, 40 lines per function, names of 3+ characters, no abbreviations, no nested ternaries. Write small functions with descriptive names and early returns.
- `package.json` and `package-lock.json` change together. Dependencies are pinned exactly (`.npmrc`).
- Node 22.12 or newer (`.nvmrc`). Use Node 22 LTS or 24 locally; Node 23 fails the engine check of some dev dependencies.
- CI: GitHub Actions. Deploy: Railway, linked to the GitHub repo, builds on push to `main`. Work happens on branches and reaches `main` only when the user merges (see git.md). Vite `base` stays `/`.
