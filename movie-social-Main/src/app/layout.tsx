import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import Navbar from "@/components/Navbar";
import PresenceProvider from "@/components/PresenceProvider";
import { FLIXXED_LOGO_SRC } from "@/lib/brand";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Flixxed — Movies, TV & Communities",
  description: "Log, rate, review and discuss films and TV shows with friends. Dark cinematic social space.",
  robots: {
    "max-image-preview": "none",
  },
  icons: {
    icon: "/flixxed-favicon.png",
    apple: "/flixxed-favicon.png",
  },
  openGraph: {
    title: "Flixxed",
    description: "Your cinematic social space — log, rate, review, and discuss film & TV.",
    images: [{ url: FLIXXED_LOGO_SRC, alt: "Flixxed" }],
  },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover" as const,
  maximumScale: 1,
  userScalable: false,
  interactiveWidget: "resizes-content" as const,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-cinematic">
        <div className="film-strip film-strip-top w-full" />
        <PresenceProvider>
          <Navbar />
          <main className="flex-1 relative">{children}</main>
        </PresenceProvider>
        <div className="film-strip film-strip-bottom w-full mt-auto" />
        <footer className="relative py-8 px-4 text-center border-t border-[var(--border)]">
          <div className="max-w-md mx-auto flex flex-col items-center gap-3">
            <img
              src={FLIXXED_LOGO_SRC}
              alt="Flixxed"
              className="h-14 sm:h-16 w-auto"
              loading="lazy"
            />
            <p className="brand-divider-star w-full max-w-xs" aria-hidden>
              ★
            </p>
            <p className="text-sm text-[var(--text-muted)]">© 2026 Flixxed · Reviews live only here</p>
            <p className="text-xs text-[var(--text-muted)]">
              <a href="/terms" className="text-[var(--text-secondary)] hover:text-gold">
                Terms
              </a>
              {" · "}
              <a href="/privacy" className="text-[var(--text-secondary)] hover:text-gold">
                Privacy
              </a>
            </p>
          </div>
        </footer>
      </body>
    </html>
  );
}
