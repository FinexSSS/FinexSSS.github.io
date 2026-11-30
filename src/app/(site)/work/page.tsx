import type { Metadata } from "next";
import Link from "next/link";

import MediaBlock from "@/components/MediaBlock";
import { credits } from "@/content/credits";
import { featured, media, more, numberOf, type Project } from "@/content/projects";

export const metadata: Metadata = { title: "Work", description: "Every project, as a plain list." };

const tools: [string, string][] = [
  ["Languages", "TypeScript, Python, Rust, C, C++, C#, SQL, Dart, PHP"],
  ["Web", "React, Next.js, TanStack Start, SvelteKit, Tailwind CSS, Node.js, Express"],
  ["Data", "PostgreSQL (Neon, Supabase), MySQL, MongoDB"],
  ["Systems", "Win32 overlapped I/O and IOCP, Tauri, egui, Flutter"],
  ["NLP", "n-gram models, HMMs, transliteration, Bangla Unicode, ONNX"],
];

const sectionLabel = "font-mono text-[12px] uppercase tracking-[0.12em] text-faint";

export default function Work() {
  return (
    <div className="mx-auto max-w-[1040px] px-5 sm:px-8">
      <section className="pt-14 pb-16 sm:pt-20">
        <p className="max-w-[34ch] text-[1.6rem] leading-[1.3] font-medium tracking-[-0.01em] sm:text-[2.1rem]">
          Computer science student at BRAC University in Dhaka. I write systems tools in Rust, language tools
          for <span lang="bn" className="font-bangla">বাংলা</span>, and web apps.
        </p>
        <p className="mt-6 max-w-[62ch] text-muted">
          The numbers here come from each project&apos;s repository: measured benchmarks, public test sets
          and plain counts. The screenshots are of the software itself.
        </p>
        <p className="mt-6 flex flex-wrap gap-x-5 font-mono text-[13px]">
          <a href="https://github.com/FinexSSS" className="link inline-flex min-h-11 items-center">
            github.com/FinexSSS
          </a>
          <a href="https://www.linkedin.com/in/shahariarakram" className="link inline-flex min-h-11 items-center">
            linkedin
          </a>
        </p>
      </section>

      <section id="work" className="scroll-mt-6">
        <h2 className={`${sectionLabel} border-b border-text pb-2`}>Selected work</h2>
        <ol>
          {featured.map((p) => (
            <WorkRow key={p.slug} project={p} />
          ))}
        </ol>
      </section>

      <section className="mt-16">
        <h2 className={`${sectionLabel} border-b border-text pb-2`}>Also</h2>
        <ol>
          {more.map((p) => (
            <li key={p.slug} className="border-b border-rule">
              <Link
                href={`/projects/${p.slug}/`}
                className="group grid grid-cols-[2.5rem_1fr] gap-x-4 py-4 sm:grid-cols-[3rem_14rem_1fr_3.5rem] sm:gap-x-8"
              >
                <span className="font-mono text-[13px] text-faint">{numberOf(p)}</span>
                <span className="font-medium group-hover:text-accent">
                  {p.name}
                  {p.nameBn && (
                    <span lang="bn" className="ml-2 font-bangla text-muted">
                      {p.nameBn}
                    </span>
                  )}
                </span>
                <span className="col-start-2 text-[15px] text-muted sm:col-start-auto">{p.tagline}</span>
                <span className="hidden text-right font-mono text-[13px] text-faint sm:block">{p.year}</span>
              </Link>
            </li>
          ))}
        </ol>
      </section>

      <section id="about" className="mt-20 scroll-mt-6">
        <h2 className={`${sectionLabel} border-b border-text pb-2`}>About</h2>
        <div className="mt-8 grid gap-12 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="max-w-[60ch] space-y-4 text-[15px] text-muted">
            <p>
              My thesis, <span className="text-text">Ekotan</span>, detects abusive Bangla comments written in
              both Bangla script and Banglish by reading each one twice: by its spelling and by its sound. We made
              its 101,580 labels by hand on{" "}
              <Link href="/projects/banglaguard/" className="link text-text">
                our own labelling site
              </Link>
              , and its sound alphabet now lives in{" "}
              <Link href="/projects/khichuri/" className="link text-text">
                khichuri
              </Link>
              .
            </p>
            <p>
              Outside language work I like problems where the engineering can be measured: how fast a copy runs,
              how much of a dying card comes back, whether two students can take the last seat in a class.
            </p>
          </div>
          <dl className="grid grid-cols-[6.5rem_1fr] gap-x-4 gap-y-3 text-[15px]">
            {tools.map(([group, items]) => (
              <div key={group} className="contents">
                <dt className="font-mono text-[12px] uppercase tracking-[0.08em] text-faint">{group}</dt>
                <dd>{items}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section id="credits" className="mt-20 mb-6 scroll-mt-6">
        <h2 className={`${sectionLabel} border-b border-text pb-2`}>Credits</h2>
        <p className="mt-6 max-w-[62ch] text-[15px] text-muted">
          The street on the <Link href="/" className="link text-text">home page</Link> uses these 3D models from
          Sketchfab, made smaller for the web. Everything else in it is drawn in code.
        </p>
        <ul className="mt-5 space-y-2 text-[14px] text-muted">
          {credits.map((c) => (
            <li key={c.href}>
              <span className="text-text">{c.use}</span>:{" "}
              <a href={c.href} className="link">
                {c.title}
              </a>{" "}
              by {c.author},{" "}
              <a href={c.licenceHref} className="link">
                {c.licence}
              </a>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function WorkRow({ project: p }: { project: Project }) {
  const m = media[p.slug];
  const live = p.links.filter((l) => l.label !== "Source");
  const source = p.links.find((l) => l.label === "Source");
  return (
    <li className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-x-4 border-b border-rule py-9 md:grid-cols-[3rem_minmax(0,1fr)_minmax(0,24rem)] md:gap-x-10">
      <span className="pt-1 font-mono text-[13px] text-faint">{numberOf(p)}</span>
      <div>
        <h3 className="text-[1.35rem] leading-tight font-semibold tracking-[-0.01em]">
          <Link href={`/projects/${p.slug}/`} className="hover:text-accent">
            {p.name}
          </Link>
          {p.nameBn && (
            <span lang="bn" className="ml-2 font-bangla text-[1.1rem] font-normal text-muted">
              {p.nameBn}
            </span>
          )}
        </h3>
        <p className="mt-2 max-w-[52ch] text-muted">{p.tagline}</p>
        {p.metric && (
          <p className="mt-4 max-w-[56ch] font-mono text-[13px] leading-relaxed">
            <span className="text-accent">{p.metric.value}</span> <span className="text-muted">{p.metric.label}</span>
          </p>
        )}
        <p className="mt-4 font-mono text-[12px] text-faint">
          {p.year} · {p.stack.join(" · ")}
        </p>
        <p className="mt-3 flex flex-wrap gap-x-5 text-[14px]">
          <Link href={`/projects/${p.slug}/`} className="link inline-flex min-h-11 items-center">
            How it works
          </Link>
          {live.map((l) => (
            <a key={l.href} href={l.href} className="link inline-flex min-h-11 items-center">
              {l.label} ↗
            </a>
          ))}
          {source && (
            <a href={source.href} className="link inline-flex min-h-11 items-center">
              Source ↗
            </a>
          )}
        </p>
      </div>
      {m && (
        <div className="col-start-2 mt-6 md:col-start-3 md:row-start-1 md:mt-1">
          <Link href={`/projects/${p.slug}/`} aria-label={`${p.name}: how it works`} className="block hover:opacity-90">
            <MediaBlock media={m} thumb />
          </Link>
        </div>
      )}
    </li>
  );
}
