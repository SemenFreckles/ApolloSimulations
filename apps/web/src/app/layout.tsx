import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { env } from "@apollo/config";
import { Nav } from "@/components/Nav";
import "./globals.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  metadataBase: new URL(env().APP_URL),
  title: { default: "APOLLO - play and publish games instantly", template: "%s · APOLLO" },
  description: "Publish a game in under a minute. Play anything instantly in your browser.",
};
export const viewport: Viewport = { themeColor: "#07070c", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={GeistSans.variable}>
      <body className="min-h-dvh">
        <Nav />
        <main className="mx-auto w-full max-w-7xl px-4 pb-24 pt-6 sm:px-6">{children}</main>
      </body>
    </html>
  );
}
