import Link from "next/link";

const navLink = "inline-flex min-h-11 items-center hover:text-accent";

/** Header and footer for the plain pages: the project list and the case studies. */
export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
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
                <Link href="/work/" className={navLink}>
                  work
                </Link>
                <Link href="/work/#about" className={navLink}>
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
    </>
  );
}
