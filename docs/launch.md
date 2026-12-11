# Launch checklist

`[x]` is done and verified in this repository. `[ ]` is not done yet. Items marked **(you)**
cannot be done from code. Milestone numbers refer to the launch-prep plan (M1 to M4).

Last updated: end of launch-prep **M3**.

## 1. Branding and naming (M1)

- [x] Product name in one constant, `PRODUCT_NAME = "APOLLO Simulations"`, fallback `"APOLLO Worlds"` (`packages/config/src/brand.ts`)
- [x] Every UI string, page title and legal page reads from it; a test fails on a hardcoded name
- [x] User-facing "Worlds" sections renamed to "Simulations" through the config
- [x] Stable routes: `/s`, `/s/{slug}`, `/@{handle}`; old `/worlds/...` links redirect
- [x] `docs/brand.md` explains the pending trademark check and how to switch
- [ ] Emails read from the constant (sign-in email does; notification emails arrive in M4)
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
- [ ] Invite emails actually delivered (needs the email key and sending domain, M4; until then the page says the email was not sent and offers the link to copy)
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

- [ ] Error monitoring (Sentry), web and server
- [x] Privacy-respecting analytics (PostHog): visit → signup → draft → publish, plus likes, comments, remixes, shares, notify-me. No cookies, no personal data, honours Do Not Track. Verified against a local stand-in
- [ ] Analytics verified against the real PostHog project (needs the key)
- [ ] Bot protection (Turnstile) on signup, waitlist, publish, comment, vote
- [ ] Rate limits on every write endpoint
- [ ] Claude API cost controls: daily cap, per-user limits, alerts at 50/80/100%, graceful fallback
- [ ] Daily database backups with a tested restore in `docs/ops.md`
- [ ] Transactional email (Resend) with SPF/DKIM/DMARC, notification preferences, unsubscribe
- [ ] Security: dependency audit, secure headers, CSRF, secrets only in env vars, admin role + 2FA
- [ ] Performance: prompt pages load fast on mobile; images optimised

## 11. Quality (M4)

- [ ] Accessibility pass (WCAG AA)
- [ ] Mobile QA (iOS Safari, Android Chrome)
- [ ] End-to-end test: invite signup → draft → publish → like → comment → remix → share → notify-me → delete account
- [ ] "Send feedback" button on every page, admin inbox

## 12. Admin dashboard (M4)

- [x] Feature flags
- [x] Invite codes
- [x] Waitlist
- [x] Demand ("notify me") with export
- [x] Reports and moderation queue
- [x] Copyright flags
- [x] DMCA requests
- [ ] Feedback inbox
- [ ] Claude API spend
- [ ] Key metrics (signups, publishes, likes, D1/D7 retention)
- [ ] All of the above in one dashboard

## 13. Manual items (you)

- [ ] Trademark check on the product name and final name chosen
- [ ] Domain and social handles secured
- [ ] Legal pages reviewed by a lawyer
- [ ] DMCA agent registered and info added
- [ ] Seed demo accounts removed
- [ ] Private beta run with at least 20–50 creators
- [ ] Backups restore tested

## Keys still to supply (asked for at the very end, by agreement)

- [ ] Sentry DSN
- [ ] PostHog project key
- [ ] Cloudflare Turnstile site key and secret
- [ ] Resend API key and a verified sending domain
