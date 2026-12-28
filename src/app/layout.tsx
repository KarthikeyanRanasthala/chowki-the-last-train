import type { Metadata } from "next";
import "@fontsource-variable/roboto-slab";
import "@fontsource-variable/oswald";
import "@fontsource-variable/space-grotesk";
import "@fontsource-variable/jetbrains-mono";
import "@fontsource/special-elite/400.css";
import "@fontsource-variable/noto-sans-devanagari";
import "@fontsource-variable/noto-sans-tamil";
import "@fontsource-variable/noto-sans-bengali";
import "@fontsource-variable/noto-sans-kannada";
import "./globals.css";

export const metadata: Metadata = {
  title: "CHOWKI: The Last Train",
  description: "Five couriers. Six minutes. Inspect the freight at Nandipur Junction before the Last Express departs.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
