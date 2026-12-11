# Prompt Premieres — ranking

How every chart on Worlds is computed. The code is `packages/db/src/simrank.ts`; the
constants there (`TRENDING`) and this document must change together. A plain-language version
for users is served at `/worlds/charts/how`.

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

- **Featured** is editorial: admins set `featured` on a prompt (from M4 the monthly Premiere
  winner takes a slot automatically).
- **New** is `publishedAt` descending.
- **From creators you follow** is `publishedAt` descending over followed accounts.

## Still to come (M4)

- **Most Wanted**: Elo from Versus head-to-heads (start 1500, K = 24, listed after 10 matches).
- **Monthly Premiere** voting and results.
- Detection of suspicious like and vote patterns feeding the moderation queue.
