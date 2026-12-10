import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "APOLLO WORLDS — Rome, 2 BC",
  description: "A living, historically grounded Rome in the year of Augustus's thirteenth consulship.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
