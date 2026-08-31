import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { ThemeScript } from "@/components/theme/theme-script";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Morrow — turn information into action",
    template: "%s · Morrow",
  },
  description:
    "Morrow reads the documents, messages and notices you receive, and turns what matters into clear actions, deadlines and decisions.",
  applicationName: "Morrow",
  // No indexing directives or verification tokens: this is a capstone build,
  // and claiming production SEO setup it does not have would be dishonest.
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#030306" },
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
  ],
  // Zooming stays available; pinch-zoom is an accessibility requirement.
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      // Set for real by ThemeScript before hydration; this default keeps
      // server-rendered markup and a JS-disabled visitor on the dark theme.
      data-theme="dark"
      // ThemeScript intentionally overwrites this attribute before React
      // hydrates, so a visitor whose stored preference is "light" always
      // shows a client/server mismatch here — that is the anti-flash
      // technique working as intended, not a bug. suppressHydrationWarning
      // is scoped to this one attribute; every other mismatch on <html>
      // still warns normally.
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        <ThemeScript />
      </head>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
