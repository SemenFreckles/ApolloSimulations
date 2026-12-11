# Prompt Premieres — ranking

How every chart on Worlds is computed. The code is `packages/db/src/simrank.ts`; the
constants there (`TRENDING`) and this document must change together. A plain-language version
for users is served at `/s/charts/how`.

## What is eligible

A prompt appears in charts only while its `status` is `LIVE` and its creator's account is
active. Soft-deleted and moderator-removed prompts drop out immediately. Mature prompts are
included only for viewers who are signed in and have confirmed they are 18 or older. Every
chart accepts an optional genre filter and returns at most 100 rows (pages show 50).

## Inputs

| Input | Definition |
|---|---|
| likes | `SimPrompt.likeCount`: one per account, removed when un-liked. Verified email required. |
| likes in window | Rows in `SimPromptLike` for the prompt with `createdAt` inside the window. |
| commenters | Distinct authors of non-hidden comments or replies on the prompt, excluding the creator. Ten comments from one person count once. |
| remixes | `SimPrompt.remixCount`: published prompts whose parent is this prompt. A remix must differ from its original to be published. |
| views | `SimPrompt.viewCount`: once per account, or per device when signed out, per 24 hours; the creator's own visits are not counted. |
| age | Hours since `publishedAt`, never below 0. |

## Trending (time-decayed)

```
score = (4·likes + 2·commenters + 8·remixes + 0.25·views) / (age_hours + 2)^1.5
```

- Weights: a remix (8) is the strongest signal, then a like (4), a distinct commenter (2),
  and a view (0.25). Views are deliberately weak because they are the easiest to inflate.
- Decay: gravity 1.5 with a 2-hour offset. The offset stops a minutes-old prompt with one
  like from topping the chart. With the same engagement a prompt scores about 35% as much
  after 6 hours as after 2, about 7% after a day, and under 0.5% after a week.
- Totals, not windows: the numerator uses all-time counts and the denominator does the
  ageing, so an old prompt returns only with a large amount of new activity.
- Ties: newer prompt first.

## Top This Week, Top This Month, Top of All Time

- Week and Month: `likes in window` over the trailing 7 or 30 days (rolling, not calendar).
  Prompts with no likes in the window are not listed.
- All Time: `likes`.
- Ties: more commenters (all-time), then the earlier `publishedAt`.

## Most Discussed

Distinct commenters (as defined above) whose comment was posted in the trailing 7 days.
Prompts with none are not listed. Ties as for the Top charts.

## Per-genre charts

Any chart with `?genre=` applies the same formula to that genre's prompts only. The genre
rows on the Worlds home are per-genre Trending.

## Home rows that are not charts

- **Featured** is editorial: admins set `featured` on a prompt. The winner of last month's
  Premiere always leads the carousel for the current month (`heroWinner`), without touching
  `featured`.
- **New** is `publishedAt` descending.
- **From creators you follow** is `publishedAt` descending over followed accounts.

## Most Wanted

Ranks prompts by `wantCount`: how many accounts have pressed "Notify me when enterable" on the
prompt's page and not taken it back.

- **One per account per prompt** (`EnterInterest`, primary key `promptId, userId`). Pressing
  again removes it and lowers the count.
- **Not your own prompt.** The action refuses it.
- **Who can ask:** signed-in accounts with a confirmed email that have finished the welcome
  step. Limited to 30 presses a minute per account.
- **Listing:** only prompts with at least one request. Ties go to more likes, then to the
  prompt published first.
- The count is public on the prompt page ("X people want to enter this world.") and is the
  number in the admin export at `/admin/demand`.

## Versus Ranking (hidden with `FEATURE_VERSUS`)

Code: `packages/db/src/versus.ts`. Versus shows a signed-in, email-verified account two
prompts and asks which world they would rather live in.

- **Rating:** Elo. Every prompt starts at 1500. After a match,
  `expected = 1 / (1 + 10^((loser - winner) / 400))` and both ratings move by
  `24 × (1 - expected)`: up for the winner, down for the loser.
- **Listing:** a prompt appears on Versus Ranking after 10 matches, ordered by rating, then by
  matches played, then by earlier publication.
- **Dealing pairs:** `pickPair` chooses the pair; the server remembers it (Redis, one hour)
  and accepts a judgement only for that pair, so nobody can pick their own match-ups. Prompts
  with fewer matches are preferred so new ones get rated. An account is never shown its own
  prompts, a Mature prompt it may not see, or a pair it has already judged
  (`VersusMatch` is unique on account + pair).
- **Limits:** 120 judgements and 30 skips an hour per account.

## Monthly Premiere

Code: `packages/db/src/premiere.ts`. One `Contest` per UTC calendar month, with a theme set by
an admin at `/admin/prompts`.

| Phase | When | What is allowed |
|---|---|---|
| Entries | 1st of the month until 7 days before it ends | Enter one live prompt of your own, published that month. Swap or withdraw it. |
| Voting | the final 7 days | One vote per account, movable. Not for your own entry. Counts are hidden and entries are shown in a different order to each viewer. |
| Results | once the month is over | Worked out on the first page view after the month ends (`finalizeDue`). |

Results: votes from accounts that are still active are counted for entries that are still
live. Most votes wins; ties go to the earlier `publishedAt`. An entry needs at least one vote
to win. The winner gets `premiereWon = "YYYY-MM"` (set once, never cleared), a place in the
Hall of Fame, and the hero slot on the Worlds home for the following month. Every entrant gets
a notification with their place.

## Anti-gaming

- Liking, commenting, publishing, voting and Versus all need a verified email.
- One like per account per prompt, one vote per account per Premiere, one judgement per
  account per pair, and creators cannot vote for or judge their own prompts.
- Rate limits: 60 likes a minute, 20 vote changes an hour, 120 Versus judgements an hour,
  10 publishes a day.
- Suspicious patterns raise a `ModerationFlag` for the admin queue and change nothing by
  themselves (`packages/db/src/moderation.ts`): 5 or more likes on one prompt within an hour
  from accounts under a day old; 3 or more Premiere votes for one entry from accounts under a
  day old; 3 or more accounts voting for one entry from the same device; an account hitting
  the like rate limit.
