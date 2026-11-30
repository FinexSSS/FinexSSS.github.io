import type { Metadata } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans, Noto_Sans_Bengali } from "next/font/google";
import Link from "next/link";
import "./globals.css";

const sans = IBM_Plex_Sans({ variable: "--font-plex-sans", subsets: ["latin"], weight: ["400", "500", "600"] });
const mono = IBM_Plex_Mono({ variable: "--font-plex-mono", subsets: ["latin"], weight: ["400", "500"] });
const bangla = Noto_Sans_Bengali({ variable: "--font-bangla-face", subsets: ["bengali"], weight: ["400", "600"] });

const description =
  "Shahariar Akram, Computer Science at BRAC University, Dhaka: systems tools in Rust, language tools for Bangla, and web apps.";

export const metadata: Metadata = {
  metadataBase: new URL("https://finexsss.github.io"),
  title: { default: "Shahariar Akram", template: "%s · Shahariar Akram" },
  description,
  openGraph: { title: "Shahariar Akram", description, url: "/", type: "website" },
};

const navLink = "inline-flex min-h-11 items-center hover:text-accent";

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable} ${bangla.variable} antialiased`}>
      <body className="min-h-screen font-sans text-[16px] leading-relaxed">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:bg-bg focus:px-3 focus:py-2"
        >
          Skip to content
        </a>
        <header className="mx-auto max-w-[1040px] px-5 sm:px-8">
          <div className="flex items-center justify-between gap-4 border-b border-text py-3">
            <Link href="/" className="inline-flex min-h-11 items-center text-[13px] font-semibold uppercase tracking-[0.14em]">
              Shahariar Akram
            </Link>
            <nav aria-label="Main" className="flex gap-5 font-mono text-[13px] text-muted">
              <Link href="/#work" className={navLink}>
                work
              </Link>
              <Link href="/#about" className={navLink}>
                about
              </Link>
              <a href="https://github.com/FinexSSS" className={navLink}>
                github ↗
              </a>
            </nav>
          </div>
        </header>
        <main id="main">{children}</main>
        <footer className="mx-auto mt-24 max-w-[1040px] px-5 sm:px-8">
          <div className="flex flex-wrap justify-between gap-x-6 gap-y-1 border-t border-rule py-8 font-mono text-[12px] text-faint">
            <span>© 2026 Shahariar Akram, Dhaka</span>
            <span>
              Set in IBM Plex and Noto Sans Bengali ·{" "}
              <a href="https://github.com/FinexSSS/FinexSSS.github.io" className="link">
                source
              </a>
            </span>
          </div>
        </footer>
      </body>
    </html>
  );
}
