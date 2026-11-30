import type { Metadata } from "next";
import { Fraunces, Hind_Siliguri, Inter, JetBrains_Mono } from "next/font/google";
import Link from "next/link";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const fraunces = Fraunces({ variable: "--font-fraunces", subsets: ["latin"] });
const mono = JetBrains_Mono({ variable: "--font-mono-face", subsets: ["latin"] });
const bangla = Hind_Siliguri({
  variable: "--font-bangla-face",
  subsets: ["bengali"],
  weight: ["400", "600"],
});

const description =
  "Shahariar Akram, Computer Science student at BRAC University, Dhaka: full-stack web apps, systems tools in Rust, and language tools for Bangla.";

export const metadata: Metadata = {
  metadataBase: new URL("https://finexsss.github.io"),
  title: { default: "Shahariar Akram", template: "%s · Shahariar Akram" },
  description,
  openGraph: { title: "Shahariar Akram", description, url: "/", type: "website" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${fraunces.variable} ${mono.variable} ${bangla.variable} antialiased`}
    >
      <body className="min-h-screen font-sans">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-surface focus:px-3 focus:py-2"
        >
          Skip to content
        </a>
        <header className="sticky top-0 z-30 border-b border-border/60 bg-bg/85 backdrop-blur-md">
          <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-2 sm:py-3">
            <Link href="/" className="inline-flex min-h-11 items-center font-display text-lg font-semibold tracking-tight">
              Shahariar Akram
            </Link>
            <nav aria-label="Main" className="-mr-3 flex text-sm text-muted">
              <Link href="/#work" className="inline-flex min-h-11 items-center px-3 hover:text-text">
                Work
              </Link>
              <Link href="/#about" className="inline-flex min-h-11 items-center px-3 hover:text-text">
                About
              </Link>
            </nav>
          </div>
        </header>
        <main id="main">{children}</main>
        <footer className="mx-auto mt-24 flex max-w-5xl flex-wrap justify-between gap-4 border-t border-border px-6 py-10 text-sm text-muted">
          <span>© 2026 Shahariar Akram</span>
          <span className="-my-3 flex gap-5">
            <a href="https://github.com/FinexSSS" className="inline-flex min-h-11 items-center hover:text-text">
              GitHub
            </a>
            <a href="https://www.linkedin.com/in/shahariarakram" className="inline-flex min-h-11 items-center hover:text-text">
              LinkedIn
            </a>
            <a href="https://github.com/FinexSSS/FinexSSS.github.io" className="inline-flex min-h-11 items-center hover:text-text">
              Site source
            </a>
          </span>
        </footer>
      </body>
    </html>
  );
}
