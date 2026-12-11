# APOLLO Simulations

> **Launch state.** The MVP that launches is **APOLLO Simulations**, the simulation-prompt
> platform at `/s`. Everything else in this repository (game uploads, the Rome 2 BC prototype,
> the Monthly Premiere, Versus) is still here and still tested, but hidden behind feature flags
> that default to off. See [docs/launch.md](docs/launch.md) for the launch checklist,
> [docs/brand.md](docs/brand.md) for the product name (pending a trademark check) and
> [docs/principles.md](docs/principles.md) for the promises the product makes.

## Feature flags

Each flag is an environment variable that is on only when set to exactly `true`. While a flag
is off its pages return 404, its links are not rendered, and its server actions and APIs refuse.
No code was deleted.

| Variable | Default | Hides |
|---|---|---|
| `FEATURE_ROME_SIM` | `false` | The walkable Rome, 2 BC prototype and its server |
| `FEATURE_GAME_UPLOADS` | `false` | Upload, Studio, game pages, the play host, game search, game moderation |
| `FEATURE_PREMIERE` | `false` | The Monthly Premiere, winner marks, the Hall of Fame |
| `FEATURE_VERSUS` | `false` | Versus matches and the Versus Ranking chart |
| `FEATURE_PUBLIC_SIGNUP` | `false` | Open signup (while off, new accounts will need an invite code: launch milestone 2) |

An admin can switch any of the first four on or off for a single account at `/admin/flags`,
which also lists every flag's current state. The definitions are in
`packages/config/src/flags.ts`; the site checks them through `apps/web/src/lib/flags.ts`.

## Private beta

While `FEATURE_PUBLIC_SIGNUP=false`:

- Signed-out visitors see a landing page at `/` with six showcase prompts and a waitlist form.
  Reading (`/s`, prompt pages, profiles, charts) stays public so links can be shared.
- A new account must enter an **invite code** in the welcome step before it can do anything.
  Accounts that existed before the beta, and admins, are let in without one.
- `/admin/invites` creates batches of codes (label, number of codes, uses per code, optional
  expiry) and switches codes off. An invite link is `/invite/{code}`.
- `/admin/waitlist` lists waitlist signups; "Send invite" gives that address its own
  single-use code and emails it. Until email is configured for production the page says the
  email was not sent and offers the link to copy.
- `/admin/demand` shows how many people pressed "Notify me when enterable" per prompt, with a
  CSV download. The same count ranks the public **Most Wanted** chart.

Locally, sign in as the admin (`mission_control`), create a code at `/admin/invites`, then use
it with any new dev-login username.

Example content: accounts made by the seed scripts are marked `isDemo` and labelled "Demo
account" on the site. Remove them and every example prompt in one command, keeping the official
account and its prompts:

```bash
npm run db:unseed
```

## Sharing, your data, analytics

**Sharing.** Every prompt (`/s/{slug}`) and profile (`/@{handle}`) has a Share menu (copy link,
the device's share sheet, X, Reddit, WhatsApp) and its own link-preview image, drawn on
request at `/og/s/{slug}` and `/og/u/{handle}`. Mature, held, removed and deleted content, and
anything by an account that is banned or being deleted, gets the generic image at `/og`.

**Deleting an account.** Settings → Your data → Delete my account. The profile, prompts and
comments are hidden at once. For 14 days the owner can sign in and cancel, which restores
everything. After that the account is erased: hourly by the worker, or by hand:

```bash
npm run accounts:purge
```

Erasing deletes the account's prompts (published prompts can be deleted, never edited).
Remixes other people published stay up and read "Remixed from a prompt that was deleted."
The database enforces this: the only change the lock allows to a published prompt's parent
is clearing it when the parent row no longer exists.

**Data export.** Settings → Your data → Download my data gives one JSON file: account
details, profile, prompts, drafts, comments, likes and follows.

**Analytics.** Events are sent from the server to PostHog (`apps/web/src/lib/analytics.ts`):
`page_view`, `waitlist_joined`, `signup_completed`, `draft_created`, `prompt_published`,
`prompt_liked`, `comment_posted`, `prompt_remixed`, `prompt_shared`, `notify_me_clicked`,
`follow`, and the account-deletion and export events. No cookies, nothing stored in the
browser, no email, name, username, IP address or content; signed-out visitors get an id that
changes daily; Do Not Track and Global Privacy Control visitors are not counted. With
`POSTHOG_KEY` empty nothing is sent.

## Running it safely: admin, limits, monitoring

Day-to-day operations are in [`docs/ops.md`](docs/ops.md); the launch checklist is
[`docs/launch.md`](docs/launch.md). In short:

- **One admin dashboard** at `/admin`: what is waiting for you (reports, held prompts,
  copyright flags, DMCA notices, feedback, waitlist), key metrics (signups, publishes, likes,
  D1/D7 retention), Claude API spend, feature flags, and which outside services are connected.
- **Admin access** needs the admin role and a code from an authenticator app.
  `npm run admin -- grant <email>` gives the role; the first visit to `/admin` walks through
  setup. Locally, `DEV_SKIP_ADMIN_2FA=true` skips the code (ignored in production).
- **"Send feedback"** is at the bottom of every page and lands in `/admin/feedback`.
- **Claude spend cap**: `CLAUDE_DAILY_BUDGET_USD` (default 20). Alerts at 50/80/100%; at the
  cap, "Help me expand" switches off and new prompts are held for review until midnight UTC.
- **Bot protection, error monitoring, analytics, email** (Turnstile, Sentry, PostHog, Resend)
  each switch on when their key is set in `.env` and are simply off without it.
- **Emails**: people choose which notification emails they get in Settings; every email has
  an unsubscribe link that works without signing in. `npm run emails:send` sends what is due
  (the worker does this hourly).
- **Backups**: `npm run db:backup` writes one; `npm run db:backup -- --test` also proves it
  restores; `BACKUP_DAILY=true` makes the worker do it daily.
- **End-to-end test**: with the site running locally, `npm run e2e` walks through invite
  signup, draft, publish, like, comment, remix, share, notify-me and account deletion.

## Legal pages (drafts)

`/terms`, `/privacy`, `/community-guidelines`, `/copyright` and `/creator-promise` are **drafts
that must be reviewed by a lawyer before public launch**. They are not legal advice. Admins see
a banner saying so on each page. Placeholders the owner must fill in (company name, contact
addresses, DMCA agent) are in `packages/config/src/legal.ts`. New accounts give a date of birth
(minimum age 13; Mature content needs 18+) and agree to the Terms and Privacy Policy; each
agreement is stored with the document version and time, and bumping a version in that file
asks everyone to agree again at their next visit.

---

# The game platform (hidden behind `FEATURE_GAME_UPLOADS`)

Publish a playable web game in under a minute; play anything instantly in the browser.

This repository contains **Phase 1 (MVP)**: sign-in, profiles, upload (`.html` and `.zip`), the
processing pipeline (validation, safety scan, pre-compression, headless boot check, thumbnail),
the sandboxed player, Explore, search, likes, threaded comments, follows, notifications, Studio
(list + edit), reporting and an admin review queue.

## How it fits together

```
apps/
  web/      Next.js 15 (App Router) + Tailwind 4. UI, server actions, API routes, Auth.js.
  worker/   BullMQ consumer. Unzip → validate → scan → compress → boot in Chromium → thumbnail.
  play/     The game host. Serves bundles on the isolated play domain with CSP/MIME/COOP/COEP.
packages/
  db/       Prisma schema, migrations, seed.
  bundle/   Pure upload rules: allowlist, index.html detection, limits, scan, engine detection.
  infra/    S3 client (multipart, presign), BullMQ queue, Redis rate limiter.
  config/   Environment parsing, limits, shared constants.
sample-games/   Four small original HTML5 games used by the seed.
```

Upload flow: the browser asks `POST /api/uploads` for presigned part URLs, PUTs the file
**directly to object storage** in 8 MB parts (three at a time, each retried on failure), then calls
`/complete`. The worker picks the job up and moves the version through
`UPLOADING → VALIDATING → PROCESSING → READY`; the upload screen polls and shows each step.

Every game is served from its own origin, `g-<gameId>.<PLAY_HOST_SUFFIX>`, and embedded with
`<iframe sandbox="allow-scripts allow-pointer-lock allow-same-origin">`.

## Run it locally

Requirements: Node 20+, and either Docker or local Postgres 16 + Redis.

```bash
cp .env.example .env
```

```bash
docker compose up -d
```

```bash
npm install
```

```bash
npx playwright install chromium
```

```bash
npm run setup
```

```bash
npm run dev
```

- `npm run setup` creates the bucket, applies migrations and seeds four users and four sample
  games. The games are queued through the real pipeline and go live a few seconds after
  `npm run dev` starts the worker.
- App: http://localhost:3000. Games are served from `http://g-<id>.play.localhost:4000`
  (browsers resolve `*.localhost` to loopback; no hosts-file edits).
- Sign in at `/signin` with the **dev login** as `nova`, `kepler`, `luna` or `mission_control`
  (admin), or type a new username to create an account. Magic-link emails land in Mailpit at
  http://localhost:8025.
- To test uploads by hand: `npm run samples:zip` writes `sample-games/dist/*.zip`; the two
  `.html` files in `sample-games/` can be uploaded as they are.

**Without Docker:** run Postgres and Redis yourself, then start an S3 stand-in with
`npm run s3:local` (keep it running) and set `S3_ACCESS_KEY_ID=S3RVER` and
`S3_SECRET_ACCESS_KEY=S3RVER` in `.env`. Magic-link email needs an SMTP server; the dev login
works without one.

### Tests

```bash
npm test
```

- `packages/bundle/src/validate.test.ts` — upload validation: formats, size and file-count limits,
  index.html detection (root and one folder deep), executables, path traversal, allowlist
  stripping, miner/phishing patterns, engine detection.
- `apps/worker/src/extract.test.ts` — real zip extraction honours the plan; corrupt zips fail cleanly.
- `apps/play/src/handler.test.ts` — security headers on the game domain: CSP, sandbox,
  frame-ancestors, no cookies/CORS, nosniff, COOP/COEP only when needed, headers on error
  responses, `application/wasm`, Brotli/gzip negotiation, host and method checks.

## Environment variables

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Postgres connection string |
| `REDIS_URL` | Redis for BullMQ and rate limits (must speak the Redis protocol) |
| `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_FORCE_PATH_STYLE` | Object storage (S3, R2 or MinIO) |
| `S3_PUBLIC_ENDPOINT` | Endpoint browsers use for presigned uploads, if different from `S3_ENDPOINT` |
| `APP_URL` | Origin of the web app. The only origin allowed to frame games and talk to the player shim |
| `PLAY_PROTOCOL`, `PLAY_HOST_SUFFIX`, `PLAY_PORT` | The isolated game domain, e.g. `https` + `apollo-play.net` |
| `PLAY_HOST_RESOLVER_RULES` | Optional Chromium host mapping so the worker can reach the play service on a private network |
| `AUTH_SECRET`, `AUTH_URL`, `AUTH_TRUST_HOST` | Auth.js |
| `EMAIL_SERVER`, `EMAIL_FROM` | SMTP for magic-link sign-in (enabled when `EMAIL_SERVER` is set) |
| `AUTH_GOOGLE_ID/SECRET`, `AUTH_DISCORD_ID/SECRET` | OAuth providers (each enabled only when both values are set) |
| `ALLOW_DEV_LOGIN` | Username-only sign-in for local development. Ignored when `NODE_ENV=production` |
| `POSTHOG_KEY`, `POSTHOG_HOST` | Product analytics. Nothing is sent while the key is empty. `ANALYTICS_DEBUG=true` prints events in the server log |
| `WORKER_CONCURRENCY` | Builds processed in parallel (default 2) |

## Security model

- **Separate, cookieless origin per game.** The play service never sets cookies or CORS headers
  and only answers `g-<id>` / `v-<id>` hosts under `PLAY_HOST_SUFFIX`.
- **Sandbox twice.** The iframe carries the sandbox attribute, and the same sandbox is sent as a
  CSP directive, so opening a game URL directly is restricted in the same way.
- **CSP on every game response:** `default-src`/`connect-src 'self'`, `form-action 'none'`,
  `frame-src 'none'`, `object-src 'none'`, `frame-ancestors <APP_URL>`. Games cannot call other
  domains. Inline scripts and `eval` are allowed because single-file and engine builds need them;
  the protection is the origin isolation.
- **postMessage bridge with origin checks both ways.** The worker injects a small shim into the
  entry HTML (mute + "loaded" signal). It only accepts messages from `APP_URL` and only posts to
  it; the player only accepts messages from the game's own origin and window.
- **Uploads:** type allowlist, executables rejected by extension and by magic number, zip-slip and
  zip-bomb guards, 500 MB / 2,000 file limits, pattern scan for miners and credential-phishing
  forms. The worker's browser may only reach the build's own origin.
- **Abuse controls:** verified email required to publish, upload/comment/report rate limits,
  uploads from accounts under 7 days old are flagged for the admin queue, Mature games require
  sign-in plus an age confirmation.

## Deploying

1. **Database:** Neon or Supabase Postgres. Run `npm run db:deploy`.
2. **Redis:** any hosted Redis that supports BullMQ (Upstash Redis protocol endpoint, Redis Cloud).
3. **Storage:** an R2 or S3 bucket, private. Allow `PUT` from `APP_URL` in the bucket's CORS rules
   (`npm run storage:init` attempts this).
4. **Web (`apps/web`):** Vercel or any Node host. `npm run build`, then `npm run start -w @apollo/web`.
5. **Play (`apps/play`):** a small always-on Node service behind a CDN, with wildcard DNS and a
   wildcard TLS certificate for `*.apollo-play.net`. The CDN must forward the `Host` header and
   vary on `Accept-Encoding`. Use a registrable domain that is different from the app's.
6. **Worker (`apps/worker`):** a container with Chromium (the official Playwright image works).
   It needs the database, Redis, storage and HTTP access to the play service.
7. Submit the play domain to the [Public Suffix List](https://publicsuffix.org) so one game cannot
   set cookies visible to its sibling subdomains.
8. Set `ALLOW_DEV_LOGIN=false` and a real `AUTH_SECRET`.

## Where this deviates from the spec, and why

| Spec | What was built | Why |
| --- | --- | --- |
| Bundles served straight from R2/CloudFront | A `play` service in front of storage | Per-game subdomains, CSP and conditional COOP/COEP need logic per request. It ports to a Cloudflare Worker later. |
| tus or S3 multipart | S3 multipart with presigned part URLs | Same direct-to-storage behaviour with no extra server; works on S3, R2 and MinIO. |
| `apollo.gg/@user/slug` routes | Middleware rewrites `/@user/...` to `/u/user/...` | `@` folders are reserved for parallel routes in the App Router. |
| Malware scanning | Pattern and magic-number scan | Catches obvious miners, phishing forms and executables. It is not antivirus; `scanText` is the hook for ClamAV. |
| Mute toggle | Injected shim suspends AudioContexts and mutes media elements | A page cannot mute a cross-origin iframe. Best effort: a game that resumes its own AudioContext can un-mute itself. |
| Upload modal | A dedicated `/upload` page | Same drag-and-drop flow; survives the long processing wait better than a modal. |
| Game subdomain per game | Opaque id (`g-<id>`), not the username | Renaming a user or game never changes the game's origin or its stored data. |
| Schema | Added `packages/infra`, `Game.pinnedAt`, media *keys* instead of URLs; `LeaderboardEntry`/`SaveData`/`Achievement` deferred | Keys keep storage location out of the database; the SDK tables arrive with the SDK in Phase 2. |
| Thumbnails/covers from CDN | Served by the app at `/media/...` with immutable caching | One less bucket policy locally; put the CDN in front of it in production. |

## Known limits of this MVP

- **Resume:** each part retries on failure, but an upload does not survive a page reload.
- **Abandoned uploads** stay in Studio as "uploading" until deleted; there is no cleanup job yet.
- **Private/unlisted builds:** the app hides the page, but the game-domain URL itself is
  unauthenticated (the domain is cookieless) and relies on the unguessable id.
- **Boot check:** fails a build if index.html won't load, the load times out or the tab crashes.
  Uncaught script errors are recorded in the processing log as warnings, not failures.
- **Threaded builds (SharedArrayBuffer):** the player page is isolated with
  `COEP: credentialless`, which Safari does not support; those builds show a warning badge there.
- **Deferred to later phases:** Orbit feed and preview clips, new builds/rollback UI (the
  `GameVersion` table is ready), Studio analytics charts, comment word filters and user blocking,
  the DMCA form, SDK features, remix.

---

# Simulation prompts (the MVP)

The prompt platform (`/s` in the main app) is where people write, publish and compete with
**simulation prompts**: blueprints for worlds people want to live in. Published prompts are
permanent and cannot be edited by anyone. Full notes: [docs/prompt-premieres.md](docs/prompt-premieres.md).

Milestones 1 and 2 are built: drafts with autosave, publishing with a database-enforced lock
and a content hash, prompt pages, likes, threaded comments, views, creator profiles, the Rome
prototype hidden behind `FEATURE_ROME_SIM`; then the home page with featured carousel and
rows, search with filters, charts ([docs/ranking.md](docs/ranking.md)), follows, notifications
and remix. Milestone 3 adds the guided builder, starter templates and "Help me expand this".
Milestone 4 adds the Monthly Premiere with its Hall of Fame, Versus and the Versus Ranking chart (both now behind
their flags), anti-gaming checks, the automatic pre-publish check, and the moderation queue with an audit
log at `/admin/prompts`.

"Help me expand this" and the pre-publish check call the Claude API. To use them locally, sign
in once with `ant auth login`, or set `ANTHROPIC_API_KEY` in `.env`, then restart
`npm run dev`. Without credentials the expand button says it is unavailable, and prompts
publish with a "published without the automatic check" flag in the moderation queue (in
production they are held for a moderator instead). Everything else works.

To see a Premiere's voting week or results early: `WORLDS_TIME_TRAVEL_DAYS=15 npm run dev`
(development only; reseed afterwards).

```bash
npm run db:deploy          # applies the SimPrompt tables and the immutability trigger
npm run db:seed:worlds     # official Rome prompt, 20 examples, example Premieres and Versus matches
npm run dev                # http://localhost:3000/s
npm test                   # includes the immutability tests (they need the database running)
npm run db:unseed:worlds   # removes the examples and demo accounts before launch
```

Cover uploads need object storage running (`docker compose up`, or `npm run s3:local`).
With the dev login, sign in as `marisol`, `okafor`, `wren`, `hoshi` (creators) or `ada` (a reader).

**Rome is hidden.** With `FEATURE_ROME_SIM=false` (the default) every Rome page redirects to
`/s` and the Rome server refuses connections. To open it for internal testing, sign in as
an admin, go to Moderation, then Feature flags, switch "Rome, 2 BC prototype" on for your own account, then "Open Rome" (with `npm run worlds:dev`
running). Set `FEATURE_ROME_SIM=true` to open it to everyone.

# Rome, 2 BC (prototype, hidden behind `FEATURE_ROME_SIM`)

A living, historically grounded Rome you can walk through and talk to. It lives in this repo
beside the platform: `packages/sim-core` (simulation), `packages/content` (history as data),
`apps/worlds-server` (authoritative server + NPC minds), `apps/worlds-web` (3D client).
Specs: `docs/world-bible.md`, `docs/public-sim.md`, `docs/private-sim.md`. Design:
`docs/architecture.md`. What is built and what is not: `docs/roadmap.md`.

**Milestones 1 to 4 are built.** There are two ways in. *Roma Mea* is your own private Rome,
where you control time and can change history. *Roma Aeterna* is the shared city: one Rome on
its own calendar, where you make a character, arrive at the docks with nothing, find work, buy
bread, and meet other real people among the simulated ones. In both, the great events of 2 BC
are staged on their days, with Augustus, Livia, Ovid and Livy present.

![The dedication of the temple of Mars Ultor, 12 May 2 BC](docs/m4-dedication.png)

In the private mode: three districts joined by
road (the Forum Romanum, a Subura street, the Tiber docks), day and night on Roman seasonal
hours, 30 people with daily routines who remember you, a guide, Historian's Notes for
everything you can see, Latin or Greek with English beneath, and a soundscape per district.
You choose who you are and the date (31 BC to AD 14), skip to the next event, save any moment
and return to it, compare branches, and in Diverge mode change history and see what is
projected to follow.

![The Subura](docs/m2-subura.png)

## Run it

It needs Node 20+ and nothing else. A database is optional (see below).

```bash
npm install
```

```bash
cp .env.example .env
```

Put your Claude API key in `.env` as `ANTHROPIC_API_KEY=...` (or run `ant auth login` once
instead). Without credentials everything still runs, and people answer with a few scripted lines.

```bash
npm run worlds:dev
```

Open http://localhost:3100. The server listens on ws://localhost:2567.

To see the shared city with more than one person, open http://localhost:3100/aeterna in two
different browsers (or one normal and one private window), since a character belongs to a browser.

What people remember about you, your saved moments, and the shared city's characters, reports
and clock are kept under `.worlds-data/` by default. To keep them in PostgreSQL instead, start the database and apply the migration once, then restart:

```bash
docker compose up -d postgres
```

```bash
npm run db:deploy
```

The server says at startup which store it is using.

| Variable | Default | Purpose |
|---|---|---|
| `ANTHROPIC_API_KEY` | none | NPC conversation through the Claude API |
| `WORLDS_PORT` | `2567` | Server port |
| `WORLDS_DIALOGUE_MODEL` | `claude-opus-5-5` | Model for direct conversation |
| `WORLDS_AMBIENT_MODEL` | `claude-haiku-5-5` | Model for background work (memory summaries, overheard lines) |
| `DATABASE_URL` | from `.env` | PostgreSQL for NPC memory, if reachable |
| `WORLDS_DATA_DIR` | `.worlds-data` | Where memory and saved moments go when PostgreSQL is not used |
| `NEXT_PUBLIC_WORLDS_SERVER` | `ws://localhost:2567` | Where the client connects |
| `WORLDS_PUBLIC_START` | `5-12` | Month and day of 2 BC on which a new shared city begins (12 May: the dedication of Mars Ultor) |
| `WORLDS_PUBLIC_TIMESCALE` | `30` | Game seconds per real second in the shared city |
| `WORLDS_PUBLIC_RESET` | unset | Set to `1` to start the shared city's calendar again from `WORLDS_PUBLIC_START` |

## Controls

Click the view to look with the mouse. `W A S D` or arrow keys walk, `Shift` hurries. `E` speaks
to someone nearby, `N` opens the Historian's Note for the building you are looking at, `B`
lists every note for the district, `T` opens the Timeline (saved moments, events, change
history), `G` calls or dismisses your guide, `M` mutes the sound, `V`
switches first and third person. Walk out along a road to reach the next district. **Exit** (top right) leaves immediately; so does typing `/exit`.

Speaking to someone who sells or hires shows buttons to buy or to ask for work; your purse,
what you are carrying and the work in hand are under the date. In the shared city `Enter` speaks
aloud to players within a dozen paces, `F` opens the card of the player beside you (give, block,
report), and **Safety** holds personal space, the block list, content intensity and the rules.
There are no time controls there: the city keeps its own time.

## Tests

`npm test` covers the Roman clock, routines, move validation, snapshots, date-aware NPC
knowledge, prompt assembly, the scripted fallback, rate limiting and memory, and for M2: path
graphs clear of buildings, roads between districts, cross-district routines, the guide, and
memory surviving a restart; and for M3: jumping the calendar, restoring a moment, the save
tree, memories rewinding with a save, and the prepared changes to history; and for M4: a
day's work and its pay, buying and eating, gifts between players, grain prices, hunger, the
staged events and who appears at them, and the first filter on player speech.
