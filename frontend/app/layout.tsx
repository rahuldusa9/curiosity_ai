import type { Metadata, Viewport } from "next";
import { DM_Sans, Fredoka, JetBrains_Mono, Outfit } from "next/font/google";
import "katex/dist/katex.min.css";
import { AppShell } from "@/components/navigation/AppShell";
import "./globals.css";

const outfitFont = Outfit({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-outfit",
  display: "swap",
});

const fredokaFont = Fredoka({
  subsets: ["latin"],
  weight: ["500", "600"],
  variable: "--font-fredoka",
  display: "swap",
});

const dmSansFont = DM_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-dm-sans",
  display: "swap",
});

const monoFont = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Curiosity — Discover something worth knowing",
  description:
    "Personalized educational knowledge discovery with a playful pastel editorial reading experience.",
  applicationName: "Curiosity",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Curiosity",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  colorScheme: "light",
  themeColor: "#FAF8F3",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${outfitFont.variable} ${fredokaFont.variable} ${dmSansFont.variable} ${monoFont.variable}`}
    >
      <body suppressHydrationWarning className="font-sans antialiased bg-[#FAF8F3] text-[#292735]">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
