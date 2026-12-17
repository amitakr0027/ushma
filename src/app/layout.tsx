import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Ushma — Warmth that reaches everyone",
  description: "A warmer, more connected way to share winter essentials with your community.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
