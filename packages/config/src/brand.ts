/**
 * The product's name lives here and nowhere else. The name is pending a trademark check
 * (see docs/brand.md). To switch, change PRODUCT_NAME to the other entry of BRANDS; every
 * page title, heading, email, legal page and share image reads from this file. A test
 * (brand.test.ts) fails if a product name is typed anywhere else in the app.
 *
 * No imports: this file is loaded by every app.
 */
const BRANDS = {
  "APOLLO Simulations": {
    /** The short mark: the logo text, the official account's display name, "by …" in legal text. */
    short: "APOLLO",
    /** The name of the section of the site, as it appears in navigation and titles. */
    section: "Simulations",
    /** What one published item is called, in running text. */
    item: "simulation prompt",
    items: "simulation prompts",
  },
  "APOLLO Worlds": {
    short: "APOLLO",
    section: "Worlds",
    item: "world prompt",
    items: "world prompts",
  },
} as const;

export type ProductName = keyof typeof BRANDS;

export const PRODUCT_NAME: ProductName = "APOLLO Simulations";
/** The documented fallback if the first choice fails its trademark check. */
export const PRODUCT_NAME_FALLBACK: ProductName = "APOLLO Worlds";

export const BRAND = { name: PRODUCT_NAME as string, ...BRANDS[PRODUCT_NAME] } as const;

/** One line for search engines and link previews. */
export const BRAND_TAGLINE = `Write, publish and share ${BRAND.items}: blueprints for worlds people want to live in.`;

/** Where things live. Routes do not contain the product name, so a rename never breaks a link. */
export const ROUTES = {
  hub: "/s",
  prompt: (slug: string) => `/s/${slug}`,
  new: "/s/new",
  drafts: "/s/drafts",
  draft: (id: string) => `/s/drafts/${id}`,
  search: "/s/search",
  chart: (id: string) => `/s/charts/${id}`,
  chartsHow: "/s/charts/how",
  premiere: "/s/premiere",
  hallOfFame: "/s/premiere/hall-of-fame",
  versus: "/s/versus",
} as const;

/** Words a prompt slug may never be, because a page lives at /s/<word>. */
export const RESERVED_SLUGS = new Set(["new", "drafts", "search", "charts", "premiere", "versus", "rome", "p", "admin", "api"]);
