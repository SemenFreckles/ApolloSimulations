# APOLLO WORLDS — Prompt Premieres

Worlds is where people write, publish and compete with **simulation prompts**: detailed
blueprints for a place and a moment someone would want to live in. APOLLO does not build the
simulations. The Rome 2 BC prototype is still in the codebase, hidden behind a flag.

## Milestones

| | Scope | State |
|---|---|---|
| M1 | Rome hidden behind a flag; drafts; publishing with immutability; prompt pages; likes; comments; profiles | **built** |
| M2 | Worlds home with rows, search, charts ([ranking.md](ranking.md)), follows and notifications, remix | **built** |
| M3 | Guided builder, "Help me expand this", starter templates | next |
| M4 | Monthly Premiere, Versus and Most Wanted, anti-gaming, pre-publish classifier, moderation queue and audit log | |

## Where things live

| Path | What |
|---|---|
| `packages/db/prisma/schema.prisma` | `SimPrompt`, `SimPromptDraft`, likes, comments, comment likes, views |
| `packages/db/prisma/migrations/20261214000000_sim_prompts` | Tables and the `sim_prompt_lock` trigger |
| `packages/db/src/simprompt.ts` | The only code that writes a published prompt: publish, hash, soft delete, moderator removal, comment settings |
| `packages/db/src/simprompt.test.ts` | Proof that locked fields cannot be changed by any path |
| `packages/db/prisma/seed-worlds.ts` | Example content and its removal |
| `packages/config/src/rome.ts` | `FEATURE_ROME_SIM` and the signed admin pass |
| `apps/web/src/app/worlds/` | Hub, editor, publish preview, prompt page, server actions |

| `packages/db/src/simrank.ts` | Chart queries and the Trending formula (documented in `docs/ranking.md`) |

Routes: `/worlds`, `/worlds/search`, `/worlds/charts/[chart]`, `/worlds/charts/how`, `/worlds/new`, `/worlds/drafts`, `/worlds/drafts/[id]`,
`/worlds/drafts/[id]/publish`, `/worlds/p/[id]`, `/worlds/rome` (admins), and a Worlds
section on `/@username`.

## Immutability

A draft (`SimPromptDraft`) is private, autosaved and freely editable. Publishing copies it
into a new `SimPrompt` row and deletes the draft. From then on these columns are locked:

`id, creatorId, title, logline, body, genre, tags, era, place, mode, rating, coverKey,
parentId, contentHash, publishedAt`

Three layers enforce it:

1. **No code path.** There is no action, route or service function that writes those columns.
   A test scans the source and fails if one appears.
2. **The database.** The `sim_prompt_lock` trigger runs before every `UPDATE` on `SimPrompt`
   and raises an error if any locked column differs. It applies to every client: the app,
   admin tooling, `psql`. Changing a published prompt would take a deliberate schema migration.
3. **A fingerprint.** At publish a SHA-256 is taken of a canonical JSON of title, logline,
   body, genre, tags, era, place, mode, rating, creator and parent (`canonicalPrompt` in
   `simprompt.ts`) and stored in `contentHash`, itself locked. The prompt page shows
   "Original, unedited · published [date]" with the hash on hover, focus or tap. The cover
   image is locked by its column but is not part of the hash.

What can still change: `status` (`LIVE`, `DELETED` by the creator, `REMOVED` by a moderator),
`statusReason`, `commentsEnabled`, `pinnedCommentId`, `featured`, and the counters.

- **Creator delete** is a soft delete: the page returns 404 for everyone and the prompt leaves
  every list, with its likes and comments. It cannot be undone from the app.
- **Moderator removal** hides the prompt from everyone except its creator and moderators, with
  a reason. It can be restored, and comes back with exactly the same content.
- Tags are stored as an array on the prompt row (rather than a join table) so the lock covers them.
- Hard `DELETE` is not blocked by the database. The app never issues one; only the seed-removal
  script and tests do.

## Rome is hidden

`FEATURE_ROME_SIM` (default `false`) is read on the server by `romeEnabled()`.

- `apps/worlds-web` middleware redirects every route to `${APP_URL}/worlds`.
- `apps/worlds-server` rooms reject every join (`onAuth` in `RomaRoom`), so the simulation
  cannot be reached by talking to the server directly.
- Nothing in Rome was deleted or restructured.
- **Per-admin override:** on `/admin` an admin can switch Rome on for their own account
  (`User.romeAccess`). `/worlds/rome` then forwards them with a pass signed with `AUTH_SECRET`
  (HMAC-SHA-256, 12 hours). The Rome web app and the Rome server each verify it. All three
  processes must share `AUTH_SECRET` and the flag, which they do when started from the same `.env`.

## Engagement rules (M1)

- **Likes:** one per account, toggled; verified email required; 60 a minute.
- **Views:** counted once per account, or per device cookie when signed out, in any 24 hours.
  The creator's own visits do not count.
- **Comments:** one level of replies; likes; Top (most liked) or New; the creator can pin one
  top-level comment and hide any; authors can edit for five minutes and delete at any time;
  verified email required.
- **Mature** prompts are left out of every list unless the visitor is signed in and has
  confirmed they are 18 or older, and the page itself asks for the same.
- Reports on prompts and their comments go to the existing moderation queue.

## Discovery, follows and remix (M2)

- **Home:** a carousel of featured prompts (admins feature a prompt from its page), then rows
  for creators you follow, Trending, Top This Week, New, Most Discussed and each genre.
- **Charts:** Trending, Top This Week, Top This Month, Top of All Time and Most Discussed, each
  filterable by genre. Formulas are in [ranking.md](ranking.md) and, in plain words, at
  `/worlds/charts/how`.
- **Search:** matches title, logline, tags, era, place and creator; filters for genre, rating,
  who it is meant for and publication date; sort by likes, newest or comments.
- **Follows and notifications:** following a creator puts their prompts first on your home and
  notifies you when they publish. Creators are notified of comments, replies, like milestones,
  remixes of their prompts and moderator removal.
- **Remix:** starts a private draft copied from a published prompt. It cannot be published
  while its text is identical to the original. Once published it is a separate prompt whose
  `parentId` (a locked column) credits the original permanently; the original lists its
  remixes. A remix that is deleted or removed stops counting. If the original is later taken
  down, the remix stays and says its source is no longer available.

## Example content

`npm run db:seed:worlds` adds the official `@apollo` account with the Rome World Bible
(`docs/world-bible.md`, verbatim, featured), four demo creators, ten demo readers and 20
example prompts with likes and comments. Example prompts have `isSeed = true`; demo accounts
use the `@seed.apollo.local` email domain.

`npm run db:unseed:worlds` removes all of it and recounts likes and comments on what remains.
The `@apollo` account and the Rome prompt are kept: they are launch content, not samples.
