# Nightmaxxing Wrapped: progress and handover

Working notes for the `wrapped` branch. **Delete this file before merging.**

## Progress

- [x] **A. Sync with upstream** tokenmaxxing `main` at `25b9746`
- [x] **B. ASCII scenes and Wrapped data** (`components/wrapped/`, `lib/wrapped*.ts`)
- [x] **C. Wrapped page and restyled story** (`/<login>/wrapped/<year>`)
- [x] **D. Card studio and link preview**
- [x] **E. Entry points** (profile strip, site banner, monthly recap, llms.txt)
- [x] **F. Review**: three independent reviews (sync, code, rollout); their findings are fixed

### Left for the owner, in this order

1. Look at the branch and decide on the two open points below.
2. Open a pull request and let CI pass. Merging to `main` deploys production, and CI never builds
   the site, so also run `bun run build`.
3. Back up production D1, then preview the deploy with `bun run plan` (needs `.env.production`).
4. Merge. The deploy applies four migrations; `claude_model_dashes` rewrites stored model names. The
   site now deploys after the API. If the deploy job fails, fix it and run it again right away.
5. Open one real preview image: `https://maxxing.nrght.eu/og/wrapped/<login>/2026.png`. It is the only
   part that cannot be tested locally. If the picture is wrong, bump `WRAPPED_STYLE_VERSION` in
   `lib/wrapped.ts` to have every image drawn again.
6. Release CLI 0.1.3, only after the deploy: the new CLI expects a field (`user.githubLogin`) that
   only the new API sends.

### Open points

- The footer, privacy page, terms and llms.txt link to upstream's Discord and X. The Discord invite
  had expired and works again after the sync, so visitors with a privacy question now land in another
  project's server.
- `cli-compat.test.ts` does not cover the two reads of `nightmaxxing stats` (`profiles.get` and
  `insights.profile`). Nothing is broken; a later sync could break released CLIs unnoticed.

## What the sync did

- Merged by applying the fork's renames to old and new upstream first, which left 25 real conflicts
  instead of 53.
- Kept from the fork: agent filter and "This month" on the leaderboard (now also across upstream's
  pages), profile insights, monthly recaps, `nightmaxxing stats`, fingerprinted preview images,
  optional Google sign-in, `ADMIN_EMAILS`, the Cloudflare preflight and diagnostics.
- `lib/recap.ts` is upstream's yearly Recap; the fork's monthly recap moved to `lib/monthly-recap.ts`.
- Upstream's "Ember" logo, favicon and banner were left out.
- `deploy.yml` runs `alchemy/bin/cli.js`: the old `alchemy.ts` path no longer exists.
- Tooling: Effect 4.0.6, alchemy beta.84, vite-plus 1.4.0, bun 1.4.4.

## How Wrapped works

- One `WrappedSummary` is built per load (`lib/wrapped-data.ts`) from three API reads. The page, story,
  card and preview image all read it, so they cannot disagree. Totals match the insights endpoint.
- Years run from 2024 to the current one. A year reads "so far" until January 2. Links point to the
  previous year during January. Banner and profile strip run in December and January.
- The persona (`lib/wrapped-persona.ts`) is the trait furthest past its threshold; it picks the scene.
- Scenes come from ascii.rest 0.4.0 but are drawn as dots by `components/wrapped/scene-player.ts`, so
  the live scene, the stills, exported PNGs and previews look the same. After changing the scene list
  or bumping ascii.rest, run `bun apps/www/script/render-scenes.ts`.
- PNGs are drawn in the browser (`components/recap/export-card.ts`): the scene first, then the text.
- Preview images use the existing pipeline and are captured again only when the card would look
  different.

## Not possible with stored data

Request or prompt counts, hour of day, projects, sessions per year.
