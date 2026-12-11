# Brand: the product name

**The name is pending a trademark check.** Until that check is done and a final name is chosen
(both are items in [launch.md](launch.md)), treat the name as provisional.

| | |
|---|---|
| Current name | `APOLLO Simulations` |
| Documented fallback | `APOLLO Worlds` |
| Where it is set | `packages/config/src/brand.ts`, constant `PRODUCT_NAME` |

## How the name is used

`brand.ts` exports `PRODUCT_NAME`, `PRODUCT_NAME_FALLBACK` and `BRAND`:

- `BRAND.name`: the full product name (page titles, link previews, legal pages, emails).
- `BRAND.short`: the short mark (`APOLLO`), used for the logo text and "by APOLLO".
- `BRAND.section`: what the section is called in navigation ("Simulations" or "Worlds").
- `BRAND.item` / `BRAND.items`: what one published thing is called in running text.

Every page title, heading, legal page and sign-in email on the site reads from these. A test
(`packages/config/src/launch.test.ts`) fails if the name is typed anywhere else in
`apps/web/src`.

Routes never contain the name. The section lives at `/s`, a prompt at `/s/{slug}` and a profile
at `/@{handle}`, so a rename never breaks a link. The old `/worlds/...` addresses redirect.

## How to switch to the fallback

1. In `packages/config/src/brand.ts`, change one line:
   ```ts
   export const PRODUCT_NAME: ProductName = "APOLLO Worlds";
   ```
2. Run `npm test` and `npm run typecheck`, then rebuild and deploy.

That changes every user-facing string, including "Simulations" to "Worlds" in navigation.

## How to switch to a different name entirely

1. Add an entry to `BRANDS` in `brand.ts` with its `short`, `section`, `item` and `items`.
2. Set `PRODUCT_NAME` to it.
3. Update the things a constant cannot reach:
   - `EMAIL_FROM` in the environment (the sender name on sign-in emails).
   - The official account's display name, if the short mark changed
     (`packages/db/prisma/seed-worlds.ts`).
   - Documentation that names the product. Find it with:
     ```bash
     grep -rn "APOLLO Simulations" README.md docs/
     ```
   - The legal pages name the company, not the product, from `LEGAL_ENTITY` in
     `packages/config/src/legal.ts`. Changing the product name is a change to the Terms:
     bump the versions in `LEGAL_DOCS` so people are asked to agree again.
   - Domain, social handles, and the app name in Google and Discord sign-in settings.

## Words that are not the brand

"world" in lower case is ordinary language for what a prompt describes ("a world people want
to live in") and stays whatever the product is called. Package names (`@apollo/...`), database
names and cookie names are internal and are not changed by a rename.
