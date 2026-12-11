# Prompt Premieres: the simulation-prompt platform

> Since the MVP launch prep, this section is the product (**APOLLO Simulations**, see
> [brand.md](brand.md)). It lives at `/s`, prompt pages at `/s/{slug}`, and old `/worlds/...`
> links redirect. The Monthly Premiere and Versus described below are hidden behind
> `FEATURE_PREMIERE` and `FEATURE_VERSUS`; the Versus chart is now called "Versus Ranking".

This is where people write, publish and compete with **simulation prompts**: detailed
blueprints for a place and a moment someone would want to live in. APOLLO does not build the
simulations. The Rome 2 BC prototype is still in the codebase, hidden behind a flag.

## Milestones

| | Scope | State |
|---|---|---|
| M1 | Rome hidden behind a flag; drafts; publishing with immutability; prompt pages; likes; comments; profiles | **built** |
| M2 | Worlds home with rows, search, charts ([ranking.md](ranking.md)), follows and notifications, remix | **built** |
| M3 | Guided builder, "Help me expand this", starter templates | **built** |
| M4 | Monthly Premiere, Versus and its ranking chart, anti-gaming, pre-publish classifier, moderation queue and audit log | **built** |

## Where things live

| Path | What |
|---|---|
| `packages/db/prisma/schema.prisma` | `SimPrompt`, `SimPromptDraft`, likes, comments, comment likes, views |
| `packages/db/prisma/migrations/20261214000000_sim_prompts` | Tables and the `sim_prompt_lock` trigger |
| `packages/db/src/simprompt.ts` | The only code that writes a published prompt: publish, hash, soft delete, moderator removal, comment settings |
| `packages/db/src/simprompt.test.ts` | Proof that locked fields cannot be changed by any path |
| `packages/db/prisma/seed-worlds.ts` | Example content and its removal |
| `packages/config/src/rome.ts` | `FEATURE_ROME_SIM` and the signed admin pass |
| `apps/web/src/app/s/` | Hub, editor, publish preview, prompt page, server actions |

| `packages/db/src/simrank.ts` | Chart queries and the Trending formula (documented in `docs/ranking.md`) |

Routes: `/s`, `/s/search`, `/s/charts/[chart]`, `/s/charts/how`, `/s/new`, `/s/drafts`, `/s/drafts/[id]`,
`/s/drafts/[id]/publish`, `/s/[slug]`, `/s/rome` (admins), and a Worlds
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

- `apps/worlds-web` middleware redirects every route to `${APP_URL}/s`.
- `apps/worlds-server` rooms reject every join (`onAuth` in `RomaRoom`), so the simulation
  cannot be reached by talking to the server directly.
- Nothing in Rome was deleted or restructured.
- **Per-admin override:** at `/admin/flags` an admin can switch Rome on for their own account
  (a `UserFlag` row, set at `/admin/flags`). `/s/rome` then forwards them with a pass signed with `AUTH_SECRET`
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
  `/s/charts/how`.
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

## Writing tools (M3)

- **Guided builder:** eight sections (The Moment, The Place, Daily Life, Sensory Details,
  Characters, Rules of the World, Public vs Private Experience, Safety & Comfort), each with a
  question and a hint. A guided draft stores its sections in `SimPromptDraft.sections`; its
  body is always `composeSections(sections)`: plain markdown with one `##` heading per filled
  section. What gets published is that markdown, so guided and freeform prompts are the same
  kind of thing once public. Definitions: `packages/config/src/sections.ts`.
- **Switching:** a draft can move between guided and freeform at any time. Guided to freeform
  keeps the composed markdown. Freeform to guided files text under headings that name a
  section into that section and keeps everything else with the section before it.
- **Starter templates** (`/s/new`): Historical Era, Futuristic City, Party / Event,
  Fantasy Realm and Blank (guided or freeform). Templates fill the sections with
  `[bracketed notes]` to answer. A draft cannot be published while any such note remains.
- **Help me expand this:** in a draft only. Guided: one button per section. Freeform: expands
  the selected text, or the whole prompt when nothing is selected. Claude receives the passage
  plus the rest of the saved draft as context and returns a suggestion; the writer chooses
  Replace, Add below or Discard, and nothing changes until they do. Limits: 10 a day per
  account (UTC day), up to 6,000 characters in and out. A refusal counts; an outage or missing
  credentials does not. Code: `apps/web/src/lib/expand.ts` (model `claude-opus-5-5`,
  overridable with `WORLDS_EXPAND_MODEL`).

## Competition (M4)

The Monthly Premiere (`/s/premiere`, Hall of Fame at `/s/premiere/hall-of-fame`) and
Versus (`/s/versus`, feeding the Versus Ranking chart) are specified, with their anti-gaming
rules, in [ranking.md](ranking.md). Code: `packages/db/src/premiere.ts`, `versus.ts`,
`moderation.ts`; tests in `competition.test.ts`.

To try the voting week and the results without waiting for the end of the month, start the
app with `WORLDS_TIME_TRAVEL_DAYS=15 npm run dev` (any number of days; ignored in production).
Results computed while time-travelling are stored for real, so reseed afterwards.

## Moderation (M4)

**Before publishing.** `publishDraftAction` runs `checkPrompt` (`apps/web/src/lib/moderate.ts`):
a few fixed, high-precision rules first, then a Claude classifier (`claude-opus-5-5`,
overridable with `WORLDS_MODERATION_MODEL`) that returns a decision, a category and the lowest
fitting rating.

- **Blocked** (the draft stays a draft and the writer is told which rule): sexual content
  involving minors; prompts targeting real private individuals; sexual or demeaning content
  about real people; instructions for real-world harm; hate content.
- **Allowed:** historical darkness (slavery, war, executions, persecution) when it is part of
  the world and not glorified, provided the rating fits. The classifier is told to judge the
  stance of the prompt, not the presence of a subject.
- **Under-rated:** if the content needs Teen or Mature and the writer chose lower, publishing
  is refused with the rating to choose. Ratings are locked after publishing, so this happens
  before.
- **No verdict** (the classifier declined or could not be reached): in production the prompt
  is published as `HELD`, visible only to its creator and moderators, until a moderator
  approves or removes it. In local development an unreachable classifier publishes the prompt
  live with `flagged = true` so work is not blocked; a declined check is held everywhere.

**After publishing.** Report buttons on prompts, comments and profiles feed `/admin`. The
Worlds queue at `/admin/prompts` lists held prompts, prompts published without the check,
suspicious-activity flags, the Premiere theme forms, and the audit log. Moderators can approve,
remove (with a reason), restore, feature, and ban. **Removal hides content; nothing can edit
it**: the database trigger applies to moderators and scripts as well.

**Audit log.** Every moderation action is a `ModerationAction` row: who, what, target, reason.
That includes automatic ones (blocked, held and unchecked publishes, Premiere results) and
creators hiding or deleting other people's comments. Rows are only ever inserted.

Mature prompts are hidden from signed-out visitors and from accounts that have not confirmed
they are 18 or over.

## Example content

`npm run db:seed:worlds` adds the official `@apollo` account with the Rome World Bible
(`docs/world-bible.md`, verbatim, featured), four demo creators, ten demo readers and 20
example prompts with likes and comments, a finished Premiere for last month, an open one for
this month, and 180 Versus judgements. Example prompts have `isSeed = true`; demo accounts
use the `@seed.apollo.local` email domain; example Premieres have ids starting `seed-contest-`.

`npm run db:unseed:worlds` removes all of it, recounts likes and comments on what remains and
rebuilds the Versus ratings from the judgements that are left.
The `@apollo` account and the Rome prompt are kept: they are launch content, not samples.
