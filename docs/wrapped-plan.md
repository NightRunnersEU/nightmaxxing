# Nightmaxxing Wrapped: plan and progress

Working notes for the `wrapped` branch. Delete this file before (or right after) merging.

## Progress

Status key: [x] done and committed, [~] in progress, [ ] not started.

- [x] **A. Sync with upstream** tokenmaxxing `main` at `25b9746`
- [x] **B. ASCII scenes and Wrapped data** (`components/wrapped/`, `lib/wrapped.ts`)
- [x] **C. Wrapped page and restyled story** (`/<login>/wrapped/<year>`)
- [x] **D. Card studio and link preview**
- [~] **E. Entry points** (profile button, banner, monthly recap, llms.txt)
- [ ] **F. Review** in the browser, light and dark, thin and empty years

### Where I left off

Page, story, card, PNG export, preview image and banner work and are committed. Next: the profile
button, the monthly recap link, `llms.txt`, `/design`, the changelog, then the review (step F).

To look at it locally without Cloudflare or real data, run the API sandbox with some seeded usage on
port 8788 (`apps/api/script/sandbox-server.ts`) and `vp dev --port 3002` in `apps/www`, then open
`http://nightmaxxing.localhost:3002/<login>/wrapped/2026`.

Decisions made while building:

- Scenes are drawn as dots by `components/wrapped/scene-player.ts`, not by ascii.rest's `mount()`, so
  the live scene, stills, exports and link preview match and pausing works.
- After the sync, one API read (`groupBy=sourceModel&includeRank=true`) covers models, agents and
  rank, so the two-pass adapter described below is not needed.
- `lib/recap.ts` keeps rows that have a cost but no tokens, and also ranks models by tokens.
- Figures and personas were checked against the four public profiles on the live API: all match.

### Only the owner can do these

1. Back up production D1, then preview the deploy with `bun run plan` (needs `.env.production`).
2. Merge. **Merging to `main` deploys production** and runs 4 migrations (listed below).
3. Release CLI 0.1.3 after the deploy, never before it: the new CLI expects a field
   (`user.githubLogin`) that only the new API sends.
4. Look at one real preview image after the deploy. Cloudflare's screenshot service cannot reach
   localhost, so it is untested until then.

## What the sync did

- Merged by applying the fork's renames to old and new upstream first, which left 25 real conflicts
  instead of 53.
- Kept from the fork: agent filter and "This month" on the leaderboard (now also across upstream's
  pages), profile insights, monthly recaps, `nightmaxxing stats`, fingerprinted preview images,
  optional Google sign-in, `ADMIN_EMAILS`, the Cloudflare preflight and diagnostics.
- Moved `lib/recap.ts` to `lib/monthly-recap.ts`, because upstream's yearly Recap uses that path.
- Kept Nightmaxxing's icon. Upstream's "Ember" logo, favicon and banner were left out.
- `deploy.yml` now runs `alchemy/bin/cli.js`: the old `alchemy.ts` path no longer exists.
- Tooling: Effect 4.0.6, alchemy beta.84, vite-plus 1.4.0, bun 1.4.4 in CI.
- Migrations that the next deploy applies: `usage_days_counted_by` (the fix for shrinking days),
  `claude_model_dashes` (rewrites stored Claude model names from dots to dashes), `login_aliases`,
  `private_boards`.
- Frozen CLI contract: one added response field, otherwise only a different way of printing nested
  types. Released CLIs 0.1.0 to 0.1.2 keep working.

## Design of Wrapped

Builds on upstream's Recap (`components/recap/`, `lib/recap.ts`), restyled in place.

### Data: one summary object, built once on the server

- `loadWrappedData(login, year)` reads identity, `insights?since&until`, `daily?groupBy=model` and `daily?groupBy=source` in parallel. It returns only the reduced summary (5-11 KB for the current profiles), never raw rows.
- Page, story, card, persona, preview image and its version all read this object.
- Adapter: base summary from model rows; agents and multi-agent days from source rows (`source = key`); rank, token kinds and cache rate from insights.
- Remove upstream's `totalTokens > 0` filter so totals match the profile. Guard divisions by zero.
- Test: summary totals, active days, streak, top model and peak day equal the insights response (zero-token, all-$0, one-day, banned and 2024 cases).

### Year rules (pure, tested functions)

- Valid: 2024 to the current UTC year.
- Open ("so far") while `utcDayKey(now) <= (year + 1)-01-01`. After that: "based on synced usage", because syncs re-send 21 days and December can move until about Jan 20.
- Featured year for links: December = current year, January = previous year.
- Empty year: 200 with "No usage synced for {year}", no Play, no card, no entry point.

### Page

- Cover: ASCII scene, block-letter WRAPPED title, headline numbers, Play. Previous, next and pause for the scene, like tokenflex.
- Play opens the full-screen `<dialog>` story: tap, hold, arrow keys, progress bars, save slide.
- Dark look = one CSS class setting `color-scheme` and all 9 tokens. Never an inline style: the production CSS build breaks that.
- Nav, margins and footer keep the visitor's theme in v1.

### Slides

1. Intro (scene)
2. Total tokens, halfway date, input / output / cache split (scene)
3. API-equivalent spend, per active day, per million tokens; rank only if top 3 (scene)
4. Biggest month, led by spend, plus the token peak when it is a different month
5. Most expensive days
6. Top models by spend
7. Which model led each month
8. Agents by tokens
9. Longest streak and year heatmap (scene)
10. Cache hit rate (scene)
11. Persona (scene)
12. Final card (scene)

Thin slides hide themselves. Copy is third person ("@login used ... in 2026"), so it reads right for visitors, past years and saved images.

### Persona

- Score = (value - threshold) / (max - threshold). Highest non-negative score wins; fixed tie order; needs 10 active days; fallback Builder.
- Marathoner: streak 21 to 90 days. Weekend Warrior: weekend token share from 0.40. Sprinter: top 3 days' spend share from 0.40, at least 14 active days. Orchestrator: multi-agent days share from 0.20. Loyalist: top model token share from 0.80, at least 3 active months. Model Hopper: monthly leader changes between vendors from 0.40, at least 3 changes. Nine-to-Fiver: weekend share at most 0.10, at least 30 active days.
- The persona picks the default scene.
- Calibrated on 4 public profiles only (4 different results).

### ASCII layer

- `ascii.rest` pinned to exactly 0.4.0 in `apps/www`. Import `mount` and single pieces, never `ascii.rest/react` (it emits all 217 pieces).
- `scenes.ts`: the 15 npm scenes, one lazy chunk each (3-10 KB gzip).
- `ascii-scene.tsx`: pre-rendered still first, live canvas mounted at idle after the slide entrance. Cover scene unmounted while the story is open. Reduced motion = still only, no auto-advance.
- Layout: top band behind the headline, fading into the ground colour. Chart-heavy slides stay plain.
- Stills script: dot-path SVGs at frame 0, committed under `src/assets/scenes`, imported with `?url`. Title generated by the same script.
- Credit "art by ascii.rest" on the page. MIT notice in the repo, outside `public/`.

### Slide export

Patch `export-card.ts`: drop the scene from the clone, replace only the avatar image, transparent stage with the dark class, then paint ground, scene canvas and text layer in that order. Shared with the card.

## PR 2: the card and the link preview

- `WrappedCard` in 3 sizes: wide 1200x630, post 1080x1350, story 1080x1920.
- Content: scene, title, total tokens, API-equivalent spend, active days, longest streak, cache hit rate, heatmap, monthly bars, agent shares, top 3 models. Model names are cut to one line.
- Controls: scene picker (lazy thumbnails), size, hide spend (stated as image only; models then rank by tokens). Scene kept in a validated `?scene=`.
- PNG made in the browser. Prepared when options change, so the iOS share sheet opens on tap.
- Link preview: `/og-card/wrapped/...` and `/og/wrapped/...` through the existing `renderOgImage`, wide only, default scene only, own style version and scope, `networkidle0`.

## PR 3: turn it on

- "2026 Wrapped" button on the profile, link from the monthly recap, line in `llms.txt`.
- Dismissible banner for signed-in users with data, Dec 1 to Jan 31.

## Not possible with stored data

Request or prompt counts, hour of day, projects, sessions per year.

## Not in v1

Importing local files without sign-in, a skill.md for agents, percentiles, "of N users", a `nightmaxxing wrapped` command, saving a scene to the account.
