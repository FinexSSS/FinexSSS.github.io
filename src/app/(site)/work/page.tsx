import type { Metadata } from "next";
import Link from "next/link";

import LetterField from "@/components/LetterField";
import ProjectCard from "@/components/ProjectCard";
import Reveal from "@/components/Reveal";
import { credits } from "@/content/credits";
import { featured, more } from "@/content/projects";

export const metadata: Metadata = {
  title: "Work",
  description: "Shahariar Akram's projects: systems tools in Rust, language tools for Bangla, and web apps.",
};

const skills = [
  {
    group: "Languages",
    items: ["TypeScript", "JavaScript", "Python", "Rust", "C", "C++", "C#", "SQL", "Dart", "PHP"],
  },
  {
    group: "Frontend",
    items: ["React", "Next.js", "TanStack Start", "SvelteKit", "Tailwind CSS", "shadcn/ui", "Framer Motion", "Three.js"],
  },
  {
    group: "Backend & data",
    items: ["Node.js", "Express", "REST APIs", "PostgreSQL (Neon, Supabase)", "MySQL", "MongoDB"],
  },
  {
    group: "Systems & NLP",
    items: ["Win32 I/O (IOCP)", "Tauri", "Flutter", "Naive Bayes & HMMs", "WebAssembly (Pyodide)", "GitHub Actions"],
  },
];

export default function Work() {
  return (
    <>
      <section className="relative overflow-hidden">
        <LetterField />
        <div className="relative mx-auto max-w-5xl px-6 pb-24 pt-16 sm:pt-24">
          <p className="text-sm uppercase tracking-widest text-muted">
            Computer Science · BRAC University, Dhaka
          </p>
          <h1 className="mt-5 font-display text-6xl font-semibold tracking-tight sm:text-8xl">
            Shahariar Akram
          </h1>
          <p className="mt-6 max-w-2xl text-lg text-muted">
            I build full-stack web apps, systems tools in Rust, and language tools for Bangla.
          </p>
          <ul className="mt-6 flex flex-wrap gap-x-6 text-sm font-medium">
            <li>
              <a href="https://github.com/FinexSSS" className="inline-flex min-h-11 items-center underline decoration-accent underline-offset-4 hover:text-accent">
                GitHub
              </a>
            </li>
            <li>
              <a
                href="https://www.linkedin.com/in/shahariarakram"
                className="inline-flex min-h-11 items-center underline decoration-accent underline-offset-4 hover:text-accent"
              >
                LinkedIn
              </a>
            </li>
            <li>
              <Link href="/?ride" className="inline-flex min-h-11 items-center underline decoration-accent underline-offset-4 hover:text-accent">
                Ride through the street instead
              </Link>
            </li>
          </ul>
        </div>
      </section>

      <section id="work" className="mx-auto max-w-5xl scroll-mt-20 px-6">
        <h2 className="font-display text-3xl font-semibold tracking-tight">Work</h2>
        <p className="mt-2 text-muted">Each one has a short case study: the problem, what I built, and the decisions that mattered.</p>
        <div className="mt-8 grid gap-5 md:grid-cols-2">
          {featured.map((project, i) => (
            <Reveal key={project.slug} className={i === 0 ? "md:col-span-2" : ""}>
              <ProjectCard project={project} wide={i === 0} />
            </Reveal>
          ))}
        </div>
      </section>

      <section className="mx-auto mt-20 max-w-5xl px-6">
        <h2 className="font-display text-2xl font-semibold tracking-tight">More projects</h2>
        <ul className="mt-6 divide-y divide-border border-y border-border">
          {more.map((p) => (
            <li key={p.slug}>
              <Link
                href={`/projects/${p.slug}/`}
                className="flex flex-col gap-1 py-5 transition-colors hover:text-accent sm:flex-row sm:items-baseline sm:gap-6"
              >
                <span className="font-medium sm:w-64 sm:shrink-0">
                  {p.name}
                  {p.nameBn && (
                    <span lang="bn" className="ml-2 font-bangla text-accent">
                      {p.nameBn}
                    </span>
                  )}
                </span>
                <span className="text-muted">{p.tagline}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section id="about" className="mx-auto mt-24 grid max-w-5xl scroll-mt-20 gap-12 px-6 md:grid-cols-[1fr_1.2fr]">
        <div>
          <h2 className="font-display text-3xl font-semibold tracking-tight">About</h2>
          <div className="mt-5 space-y-4 text-muted">
            <p>
              I study Computer Science at BRAC University in Dhaka. My thesis, Ekotan, detects abusive
              Bangla comments written in Bangla script and Banglish by reading each one twice: by its
              spelling and by its sound. We made its 101,580 labels by hand on{" "}
              <Link href="/projects/banglaguard/" className="text-text underline decoration-accent underline-offset-4">
                our own labelling site
              </Link>
              , and its sound alphabet now lives in{" "}
              <Link href="/projects/khichuri/" className="text-text underline decoration-accent underline-offset-4">
                khichuri
              </Link>
              .
            </p>
            <p>
              I like projects where the engineering shows: a measured benchmark, a database that cannot
              double-book a seat, a file copier that picks an I/O strategy per file. I also enjoy the
              visual side of the web: 3D, animation and sound.
            </p>
          </div>
        </div>
        <div className="grid gap-6 sm:grid-cols-2">
          {skills.map((s) => (
            <div key={s.group}>
              <h3 className="text-xs uppercase tracking-widest text-muted">{s.group}</h3>
              <ul className="mt-3 flex flex-wrap gap-2">
                {s.items.map((item) => (
                  <li key={item} className="rounded-full border border-border px-3 py-1 text-sm">
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <section id="credits" className="mx-auto mt-24 max-w-5xl scroll-mt-20 px-6">
        <h2 className="font-display text-2xl font-semibold tracking-tight">Credits</h2>
        <p className="mt-2 max-w-2xl text-muted">
          The <Link href="/?ride" className="text-text underline decoration-accent underline-offset-4">street</Link> uses
          these 3D models from Sketchfab, made smaller for the web. Everything else in it is drawn in code.
        </p>
        <ul className="mt-6 divide-y divide-border border-y border-border text-sm">
          {credits.map((c) => (
            <li key={c.href} className="flex flex-col gap-1 py-3 sm:flex-row sm:gap-6">
              <span className="text-muted sm:w-44 sm:shrink-0">{c.use}</span>
              <span>
                <a href={c.href} className="underline decoration-border underline-offset-4 hover:text-accent">
                  {c.title}
                </a>{" "}
                by {c.author} ·{" "}
                <a href={c.licenceHref} className="text-muted underline decoration-border underline-offset-4 hover:text-accent">
                  {c.licence}
                </a>
              </span>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
