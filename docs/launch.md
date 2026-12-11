# Launch checklist

`[x]` is done and verified in this repository. `[ ]` is not done yet. Items marked **(you)**
cannot be done from code. Milestone numbers refer to the launch-prep plan (M1 to M4).

Last updated: end of launch-prep **M4**. "Stand-in" means verified against a local fake of the outside service, because the real keys are being supplied last, by agreement.

## 1. Branding and naming (M1)

- [x] Product name in one constant, `PRODUCT_NAME = "APOLLO Simulations"`, fallback `"APOLLO Worlds"` (`packages/config/src/brand.ts`)
- [x] Every UI string, page title and legal page reads from it; a test fails on a hardcoded name
- [x] User-facing "Worlds" sections renamed to "Simulations" through the config
- [x] Stable routes: `/s`, `/s/{slug}`, `/@{handle}`; old `/worlds/...` links redirect
- [x] `docs/brand.md` explains the pending trademark check and how to switch
- [x] Emails read from the constant (sign-in, invite, notification digest, spend alerts)
- [x] Link-preview images read from the constant

## 2. Feature flags (M1)

- [x] `FEATURE_ROME_SIM=false` verified: pages redirect, server refuses joins
- [x] `FEATURE_GAME_UPLOADS=false`: upload, studio, game pages, play host, game search, game APIs and nav links hidden; code kept
- [x] `FEATURE_PREMIERE=false`: Premiere pages, actions, winner marks, hero slot, Hall of Fame hidden; code kept
- [x] `FEATURE_VERSUS=false`: Versus pages, actions and the Versus Ranking chart hidden; code kept
- [x] `FEATURE_PUBLIC_SIGNUP=false` defined
- [x] Signup requires an invite code while `FEATURE_PUBLIC_SIGNUP` is off (admins excepted; existing accounts kept)
- [x] Admin per-account overrides for flags (`/admin/flags`)
- [x] Admin page listing every flag's current state (`/admin/flags`)

## 3. MVP scope

- [x] Accounts, drafts, publish with immutability, prompt pages
- [x] Likes, comments, follows, notifications, profiles
- [x] Search, charts (Trending, Top Week, Top Month, All-Time, per genre)
- [x] Remix, guided builder, templates, "Help me expand this"
- [x] Everything else flagged off

## 4. Ownership and creator terms (M1)

- [x] Draft Terms: creators keep ownership; licence to display, distribute and develop into simulations
- [x] Creator Credit Promise: short version on the publish screen, full page at `/creator-promise`
- [x] Clearly marked placeholder for future revenue-share terms (no numbers invented)
- [x] "A published world is a promise" in `docs/principles.md`, linked from the Creator Promise page

## 5. Legal pages (M1, drafts)

- [x] `/terms`, `/privacy`, `/community-guidelines`, `/copyright`, `/creator-promise` drafted
- [x] Each has the header comment and an admin-only banner: "DRAFT — must be reviewed by a lawyer before public launch."
- [x] Minimum age 13 (date of birth at signup; under-13 accounts are not kept)
- [x] Mature content needs an 18+ date of birth plus self-attestation
- [x] DMCA page with takedown form; placeholder for the registered agent
- [x] Repeat-infringer policy
- [x] Copyrighted-worlds policy in the Community Guidelines and on the publish screen
- [x] Pre-publish check holds likely franchise-based prompts for review
- [x] Privacy Policy lists data collected, analytics, cookies, account deletion
- [x] Signup requires agreeing to Terms and Privacy (checkbox, stored with timestamp and version)
- [x] Changed legal documents ask for agreement again at the next visit
- [ ] Company name, contact addresses and DMCA agent filled in (`LEGAL_ENTITY` in `packages/config/src/legal.ts`) **(you)**

## 6. Private beta (M2)

- [x] Invite codes: batches, usage limits, labels, optional expiry, switch off (`/admin/invites`)
- [x] Invite links (`/invite/{code}`) that carry the code through sign-in
- [x] Public landing page: what it is, 6 showcase prompts, waitlist signup (`/` when signed out)
- [x] Admin waitlist with one-click "send invite" (`/admin/waitlist`)
- [x] Invite emails sent through Resend (verified against a stand-in; without a key the page says the email was not sent and offers the link to copy)
- [ ] Invite email delivered to a real inbox (needs the Resend key and sending domain) **(you)**
- [x] Seed demo accounts labelled "Demo account" on profiles and prompt pages
- [x] Demo accounts and example prompts removable in one command (`npm run db:unseed`)
- [x] Official account's prompts kept when demo content is removed (verified)

## 7. "Notify me when enterable" (M2)

- [x] Button on every prompt page
- [x] Public count: "X people want to enter this world."
- [x] "Most Wanted" chart ranked by this count (`/s/charts/most-wanted`, and a row on the hub)
- [x] Admin export of demand per prompt (`/admin/demand`, CSV download)
- [ ] Telling those people when a world becomes enterable (nothing is enterable yet; the list is kept)

## 8. Sharing and virality (M3)

- [x] Dynamic link-preview images for prompts and profiles (`/og/s/{slug}`, `/og/u/{handle}`, 1200×630; Mature, hidden and deleted content gets the generic image)
- [x] Share button on prompts and profiles: copy link, native share, X, Reddit, WhatsApp
- [x] Clean URLs: `/s/{slug}` and `/@{handle}`
- [ ] Link previews tested on X, Discord, iMessage, WhatsApp, Reddit **(you, with a deployed URL)**

## 9. Account and data rights (M3)

- [x] Self-serve account deletion, 14-day grace, hidden immediately, cancel by signing in (Settings → Your data)
- [x] Erasure after 14 days: hourly in the worker, or `npm run accounts:purge`; remixes by others stay and say "Remixed from a prompt that was deleted."
- [x] Published prompts can be deleted, never edited: tests proving both (`packages/db/src/account.test.ts`, `simprompt.test.ts`)
- [x] Data export (JSON: account, profile, prompts, drafts, comments, likes, follows)
- [ ] A single prompt deleted by its creator is hidden at once but only erased with the account: decide with the lawyer whether to erase sooner **(you)**

## 10. Launch hardening (M3 analytics, M4 the rest)

- [x] Error monitoring (Sentry) in the web app (browser, server, middleware), the worker and the play host. Errors only; personal data collection switched off. Test page at `/admin/debug-error`. Verified against a stand-in
- [ ] Sentry verified with the real project (needs the DSN)
- [x] Privacy-respecting analytics (PostHog): visit → signup → draft → publish, plus likes, comments, remixes, shares, notify-me. No cookies, no personal data, honours Do Not Track. No selling or sharing of user data. Verified against a stand-in
- [ ] Analytics verified against the real PostHog project (needs the key)
- [x] Bot protection (Turnstile) on signup, waitlist, sign-in email, publish, comment, vote. Passing once is remembered for 12 hours. Verified against a stand-in
- [ ] Turnstile widget seen working in a real browser (needs the keys; the widget cannot load in the build environment)
- [x] Rate limits on every write endpoint. A test fails if a new action or API route has none
- [x] Claude API cost controls: daily cap (`CLAUDE_DAILY_BUDGET_USD`, default $20), per-user limits, admin alerts at 50/80/100% (email and queue), and at the cap "Help me expand" switches off and new prompts are held for review
- [x] Daily database backups (worker, `BACKUP_DAILY=true`) and a tested restore (`npm run db:backup -- --test`), documented in `docs/ops.md`
- [x] Transactional email through Resend: sign-in links, invites, notification digests, spend alerts
- [x] Notification preferences (Settings → Emails) and unsubscribe links that work without signing in, plus one-click unsubscribe for mail apps
- [ ] SPF, DKIM and DMARC records added for the sending domain (steps in `docs/ops.md`) **(you)**
- [x] Security: secure headers with a per-request Content-Security-Policy nonce; CSRF protection; secrets only in env vars (a test fails on a committed key); admin routes require the admin role and two-step sign-in (authenticator app, recovery codes)
- [x] Dependency audit run and fixed where a safe fix exists (29 advisories down to build-only tooling and the switched-off Rome server; details in `docs/ops.md`)
- [ ] Prisma 7 upgrade to clear the remaining audit items (after launch)
- [x] Performance: on an emulated mid-range phone on a slow connection, the home page, hub, prompt, profile and chart pages show their content in about one second with no layout shift; page code cut from 185 kB to 104 kB
- [x] Images optimised: uploads are resized, converted to WebP and stripped of hidden data; covers and avatars load lazily; cached for a year

## 11. Quality (M4)

- [x] Accessibility pass (WCAG 2.2 AA, automated axe scan of 25 pages and states: no violations; links in text underlined, every control named, tap targets at least 24px)
- [ ] Accessibility check by hand with a screen reader (VoiceOver or NVDA) **(you, recommended)**
- [x] Mobile QA at iPhone 14, Pixel 7 and iPhone SE sizes in an emulator: 308 checks (no sideways scrolling, tap targets, no zoom-on-focus, menus and dialogs)
- [ ] Mobile QA on a real iPhone (Safari) and a real Android phone (Chrome): only Chromium was available here, so Safari itself is untested **(you)**
- [x] End-to-end test: invite signup → draft → publish → like → comment → remix → share → notify-me → delete account (`npm run e2e`, 11 steps, passes with no keys)
- [x] "Send feedback" button on every page (signed in or out), admin inbox at `/admin/feedback`

## 12. Admin dashboard (M4)

One dashboard at `/admin`, with a navigation bar to every section.

- [x] Feature flags
- [x] Invite codes
- [x] Waitlist
- [x] Demand ("notify me") with export
- [x] Reports and moderation queue
- [x] Copyright flags
- [x] DMCA requests
- [x] Feedback inbox
- [x] Claude API spend (today against the cap, 14-day history)
- [x] Key metrics (signups, publishes, likes, comments, active accounts, D1/D7 retention; demo accounts excluded)
- [x] All of the above in one dashboard

## 13. Manual items (you)

- [ ] Trademark check on the product name and final name chosen
- [ ] Domain and social handles secured
- [ ] Legal pages reviewed by a lawyer
- [ ] DMCA agent registered and info added
- [ ] Seed demo accounts removed
- [ ] Private beta run with at least 20–50 creators
- [ ] Backups restore tested against the production database (`npm run db:backup -- --test`; passes in development)
- [ ] Each admin has set up two-step sign-in; admin role given with `npm run admin -- grant <email>`
- [ ] Sending domain verified in Resend, with SPF, DKIM and DMARC
- [ ] Real-device check on an iPhone and an Android phone
- [ ] Spending limit also set in the Anthropic Console

## Keys still to supply (asked for at the very end, by agreement)

- [ ] Sentry DSN (`NEXT_PUBLIC_SENTRY_DSN`)
- [ ] PostHog project key (`POSTHOG_KEY`)
- [ ] Cloudflare Turnstile site key and secret (`TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`)
- [ ] Resend API key and a verified sending domain (`RESEND_API_KEY`, `EMAIL_FROM`)

Everything runs without them: with a key empty, that service is simply off.
