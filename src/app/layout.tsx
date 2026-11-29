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
  "Shahariar Akram: Computer Science student at BRAC University building full-stack web apps, fast systems tools in Rust, and language technology for Bangla.";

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
        <header className="mx-auto flex max-w-5xl items-center justify-between px-6 py-6">
          <Link href="/" className="font-display text-lg font-semibold tracking-tight">
            Shahariar Akram
          </Link>
          <nav aria-label="Main" className="flex gap-6 text-sm text-muted">
            <Link href="/#work" className="hover:text-text">
              Work
            </Link>
            <Link href="/#about" className="hover:text-text">
              About
            </Link>
            <Link href="/#contact" className="hover:text-text">
              Contact
            </Link>
          </nav>
        </header>
        <main id="main">{children}</main>
        <footer className="mx-auto mt-24 max-w-5xl border-t border-border px-6 py-10 text-sm text-muted">
          © 2026 Shahariar Akram · Built with Next.js, deployed on GitHub Pages ·{" "}
          <a href="https://github.com/FinexSSS/FinexSSS.github.io" className="underline hover:text-text">
            source
          </a>
        </footer>
      </body>
    </html>
  );
}
