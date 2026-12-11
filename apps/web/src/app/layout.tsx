import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { GeistSans } from "geist/font/sans";
import { BRAND, BRAND_TAGLINE, LEGAL_DOCS, env } from "@apollo/config";
import { Footer } from "@/components/Footer";
import { Nav } from "@/components/Nav";
import { PageViews } from "@/components/PageViews";
import { DeletionStep } from "@/components/DeletionStep";
import { WelcomeStep } from "@/components/WelcomeStep";
import { getViewer } from "@/lib/session";
import "./globals.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  metadataBase: new URL(env().APP_URL),
  title: { default: BRAND.name, template: `%s · ${BRAND.name}` },
  description: BRAND_TAGLINE,
  applicationName: BRAND.name,
  openGraph: { siteName: BRAND.name, type: "website", images: [{ url: "/og", width: 1200, height: 630, alt: BRAND.name }] },
  twitter: { card: "summary_large_image" },
};
export const viewport: Viewport = { themeColor: "#07070c", width: "device-width", initialScale: 1 };

/** Pages an account may read before it has agreed to the terms and given a date of birth. */
const OPEN_BEFORE_WELCOME = ["/welcome", "/signin", ...Object.values(LEGAL_DOCS).map((d) => d.path)];

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const viewer = await getViewer();
  // An account that has not finished the welcome step sees it in place of the page it asked
  // for. Shown here rather than redirected to, so a redirect can never loop.
  const gate = !!viewer?.needsOnboarding && !OPEN_BEFORE_WELCOME.includes((await headers()).get("x-pathname") ?? "/");
  return (
    <html lang="en" className={GeistSans.variable}>
      <body className="flex min-h-dvh flex-col">
        <Nav />
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 pb-24 pt-6 sm:px-6">{gate && viewer ? (viewer.pendingDeletion ? <DeletionStep viewer={viewer} /> : <WelcomeStep viewer={viewer} />) : children}</main>
        <Footer />
        <PageViews />
      </body>
    </html>
  );
}
