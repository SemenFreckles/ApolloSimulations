# Operations guide

How to run the site once it is live: backups, email, admin accounts, monitoring, the Claude
spend cap, and what the background worker does. Every command runs from the repository root
and reads its settings from `.env` (see `.env.example` for the full list).

## 1. What must be running

| Process | Command | What it does |
|---|---|---|
| Web app | `npm run build -w @apollo/web` then `npm run start -w @apollo/web` | The site |
| Worker | `npm run start -w @apollo/worker` | Hourly and daily jobs (below) |
| PostgreSQL 16, Redis | your hosting | Data, rate limits |
| Object storage (S3 or R2) | your hosting | Uploaded images, optional backup copies |

The play host (`apps/play`) and the Rome apps are only needed if their feature flags are
switched on. For the MVP launch they are off and need not be deployed.

After each deploy: `npm run db:deploy` (applies new database migrations; safe to repeat).

## 2. Worker jobs

The worker runs these on its own. Each can also be run by hand.

| Job | When | By hand |
|---|---|---|
| Erase accounts whose 14-day deletion grace period has passed | hourly | `npm run accounts:purge` |
| Send notification emails (one digest per person, 10 minutes after the first unread notification) | hourly | `npm run emails:send` |
| Database backup, if `BACKUP_DAILY=true` | daily | `npm run db:backup` |

If the worker is down, nothing is lost: the jobs catch up when it starts again.

## 3. Backups and restore

### Making backups

`npm run db:backup` writes one compressed archive (`pg_dump` custom format) to `BACKUP_DIR`
(default `./backups`). Set `BACKUP_DAILY=true` and the worker does this once a day.

- `BACKUP_KEEP_DAYS` (default 30): older archives are deleted.
- `BACKUP_UPLOAD=true`: each archive is also copied to object storage under `backups/`.
  That folder is never served to the public. **Turn this on in production**, so a backup
  survives the loss of the machine it was made on.
- The machine needs the PostgreSQL client tools (`pg_dump`, `pg_restore`) at the same major
  version as the server (16).

If your database host offers its own automatic backups or point-in-time recovery, switch
that on as well. The two protect against different failures.

### Testing a restore (do this before launch, then monthly)

```bash
npm run db:backup -- --test
```

This makes a backup and immediately proves it restores. Or test an existing archive:

```bash
npm run db:restore-test
```

The test restores the archive into a scratch database (`<name>_restore_test`), checks that
every table is present with the row counts recorded at backup time, that the migration
history matches, and that the rule making published prompts uneditable was restored and
still refuses an edit. Then it drops the scratch database. The live database is never
touched. It prints `Restore test PASSED` or the first thing that differed.

Last verified in development on 2026-12-11: 40 tables, 587 rows, 14 migrations, edit refused.
**You still need to run it once against the production database** (launch checklist, section 13).

The database role needs the `CREATEDB` permission for the test. On a managed service that
refuses it, create an empty second database by hand and restore into that:

```bash
pg_restore --no-owner --no-privileges --dbname "postgresql://USER:PASSWORD@HOST:5432/EMPTY_DB" backups/apollo-YYYY-MM-DD-HHMMSS.dump
```

### Restoring for real (after data loss)

1. Stop the web app and the worker.
2. Create a new, empty database. Do not restore over the damaged one: keep it for investigation.
3. Restore the newest good archive into it with the `pg_restore` command above.
4. Point `DATABASE_URL` at the new database, run `npm run db:deploy`, then start the web app and worker.
5. Anything written after the archive was made is gone. Tell affected people if that matters.

Accounts erased after the backup was taken come back with a restore. Run
`npm run accounts:purge` straight afterwards: deletion requests older than 14 days are
erased again. Requests made after the backup are lost with the rest, which is one reason to
keep backups frequent.

## 4. Email

Sign-in links, invite emails, notification digests and spend alerts are sent through
[Resend](https://resend.com) when `RESEND_API_KEY` is set. Without it, `EMAIL_SERVER` (any
SMTP server) is used; with neither, emails are printed in the server log, which is how
development works with no keys.

### Setting up the sending domain (you)

1. In Resend, add your domain (a subdomain such as `mail.yourdomain.com` keeps your main
   domain's reputation separate). Resend shows the DNS records to add. They are of three kinds:
   - **SPF**: a TXT record on the sending subdomain, of the form `v=spf1 include:amazonses.com ~all`,
     plus an MX record for bounces. It says which servers may send for your domain.
   - **DKIM**: a TXT record at `resend._domainkey.<your domain>` holding a public key. It
     lets receivers verify that a message really came from you and was not altered.
   - **DMARC**: a TXT record you write yourself at `_dmarc.<your domain>`. Start with
     `v=DMARC1; p=none; rua=mailto:dmarc@yourdomain.com` to collect reports without affecting
     delivery. After a week or two of clean reports, tighten to `p=quarantine`, then `p=reject`.
   Use the exact values Resend shows you: they are specific to your account.
2. Wait for Resend to show the domain as verified.
3. Set `EMAIL_FROM` to an address on that domain, for example
   `APOLLO Simulations <hello@mail.yourdomain.com>`, and set `RESEND_API_KEY`.
4. Send yourself a sign-in link. In Gmail, "Show original" should say SPF, DKIM and DMARC all PASS.

### What gets sent

- **Always**: sign-in links, invite emails, moderation decisions about your own content.
- **By choice** (Settings, "Emails"): comments and replies, remixes, like milestones, new followers.
  Each email has links to switch off that kind or all optional email without signing in, and
  carries the headers mail apps use for their own "Unsubscribe" button.
- Demo accounts, suspended accounts and addresses that cannot receive mail are skipped.
- A failed send is not retried, so an outage cannot become a flood later.

## 5. Admin accounts and two-step sign-in

Admin pages need two things: the admin role, and a code from an authenticator app (any
TOTP app: 1Password, Google Authenticator, Authy and so on) entered in the last 12 hours on
that device.

```bash
npm run admin -- list
```

```bash
npm run admin -- grant person@example.com
```

```bash
npm run admin -- revoke person@example.com
```

```bash
npm run admin -- reset-2fa person@example.com
```

- The person must have signed in once before `grant` can find them.
- On their first visit to `/admin` they are walked through setup: scan the QR code, enter a
  code, and save the ten recovery codes that are shown **once**. Each recovery code works
  one time, in place of an authenticator code.
- Lost phone and no recovery codes: run `reset-2fa`. They set it up again on their next visit.
- "Lock admin on this device" on `/admin/2fa` ends the 12 hours early (use it on shared computers).
- Changing `AUTH_SECRET` invalidates every stored authenticator secret, because they are
  encrypted with it. Everyone would need `reset-2fa`. Avoid changing it; if you must, plan for this.
- `DEV_SKIP_ADMIN_2FA=true` skips the code in development only. It is ignored in production.

Keep the number of admins small, and remove the role when someone no longer needs it.

## 6. Error monitoring (Sentry)

Set `NEXT_PUBLIC_SENTRY_DSN` (and rebuild the web app: the value is built into the browser
code). The worker and play host read `SENTRY_DSN`, falling back to the same variable.

- Errors only. No performance tracing, no session replay.
- Collection of IP addresses, cookies, headers, form contents, query strings and account
  details is switched off, and anything identifying a person is stripped again before sending.
- To confirm it works after deploying: sign in as an admin, open `/admin/debug-error`, press
  "Raise a test error", and look for "Deliberate test error" in Sentry within a minute.
- In Sentry, set an alert rule to email you on any new issue.

## 7. Claude API spend cap

`CLAUDE_DAILY_BUDGET_USD` (default 20) is the most the site spends on the Claude API in one
UTC day. Spend is estimated from the token counts each call reports and shown on `/admin`.

- At 50%, 80% and 100% every admin gets an email, and an entry appears in the prompt queue (`/admin/prompts`).
- At 100%, until midnight UTC:
  - "Help me expand this" tells writers it is unavailable today. Their drafts are untouched.
  - Newly published prompts are **held for review** instead of being checked automatically.
    Approve or reject them at `/admin/prompts`. Nothing is published unchecked.
- Per-person limits apply as well: 10 expansions a day each, and publishing is rate limited.
- The estimate uses list prices in `packages/db/src/claude.ts`. Update `CLAUDE_PRICES` if
  prices change. Set a spending limit in the Anthropic Console too, as a second line of defence.
- The Rome prototype's own Claude calls are not under this cap. It is switched off for launch.

## 8. Bot protection (Cloudflare Turnstile)

Set `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY` (create a widget in the Cloudflare
dashboard, "Managed" mode, and list your domain). The check then appears on the waitlist
form, signup, the sign-in email form, and on publishing, commenting and voting. A signed-in
person who passes is not asked again for 12 hours.

If Cloudflare itself is unreachable the check lets people through rather than locking
everyone out; rate limits still apply. With the keys empty there is no check.

## 9. Rate limits

Every action that changes something is limited, per account and, for signed-out forms, per
IP address. Someone over a limit sees a "Slow down" page or message and can carry on a
minute later. A test (`apps/web/src/lib/launch-guards.test.ts`) fails the build if a new
action or API route is added without a limit, or an admin page without the admin check.

To clear all limits in an emergency (for example after a false alarm at an event):

```bash
redis-cli --scan --pattern 'rl:*' | xargs -r redis-cli del
```

## 10. Security notes

- **Secrets** live only in environment variables. `.env` is ignored by git, and a test fails
  if anything that looks like a key is committed.
- **Headers**: a strict Content-Security-Policy with a fresh nonce on every page, no framing
  by other sites, HSTS, and a limited Permissions-Policy. If you add a third-party script or
  image host, add its origin in `apps/web/src/middleware.ts`.
- **Cross-site request forgery**: forms use Next.js Server Actions, which only accept
  requests from the site's own origin; the upload and page-view API routes check the origin themselves; the one-click unsubscribe endpoint is open to mail apps by design and protected by a signed link;
  session cookies are `SameSite=Lax`.
- **Uploads**: images are identified by their content, resized, re-saved as WebP and stripped
  of hidden data (camera, date, location) before being stored.
- **Dependency audit** (`npm audit --omit=dev`), last run 2026-12-11. Fixed: the mail library,
  the validation library, the error-monitoring SDK and the CSS toolchain were upgraded.
  Remaining, accepted for launch:
  - Prisma's command-line tooling (`@prisma/config` and its helpers). Used only when running
    migrations, never on user input. The fix is Prisma 7, a major upgrade to plan after launch.
  - Colyseus and its helpers. Used only by the Rome prototype server, which is switched off
    and not deployed.
  Run the audit again before each release.

## 11. Analytics (PostHog)

Set `POSTHOG_KEY` (and `POSTHOG_HOST` for the US cloud). Events are sent from the server
with an internal account number only; no cookies; "Do Not Track" is honoured. The key
metrics on `/admin` come from the site's own database and work without PostHog.

## 12. Routine checks

| How often | What |
|---|---|
| Daily | `/admin`: queues waiting for you, Claude spend |
| Weekly | Feedback inbox; Sentry issues; signups and retention on `/admin` |
| Monthly | `npm run db:restore-test`; `npm audit --omit=dev`; review who has the admin role |
| Each release | `npm run typecheck`, `npx vitest run`, `npm run e2e` (needs the site running locally) |
