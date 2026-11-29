import Link from "next/link";

import LetterField from "@/components/LetterField";
import ProjectCard from "@/components/ProjectCard";
import { featured, more } from "@/content/projects";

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

export default function Home() {
  return (
    <>
      <section className="relative overflow-hidden">
        <LetterField />
        <div className="relative mx-auto max-w-5xl px-6 pb-24 pt-16 sm:pt-24">
          <p className="text-sm uppercase tracking-widest text-muted">
            Computer Science · BRAC University, Dhaka
          </p>
          <h1 className="mt-5 max-w-3xl font-display text-5xl font-semibold leading-[1.05] tracking-tight sm:text-7xl">
            I build software that is fast, careful, and fluent in <span className="text-accent">Bangla</span>.
          </h1>
          <p className="mt-6 max-w-2xl text-lg text-muted">
            I&apos;m Shahariar Akram, working towards full-stack engineering. I build web apps with React
            and Next.js, systems tools in Rust, and language technology for the way people in Bangladesh
            actually write.
          </p>
          <div className="mt-10 flex flex-wrap gap-3">
            <Link
              href="/#work"
              className="rounded-full bg-text px-5 py-2.5 text-sm font-medium text-bg transition-opacity hover:opacity-85"
            >
              See my work
            </Link>
            <a
              href="https://github.com/FinexSSS"
              className="rounded-full border border-border px-5 py-2.5 text-sm font-medium hover:border-accent"
            >
              GitHub
            </a>
            <a
              href="https://www.linkedin.com/in/shahariarakram"
              className="rounded-full border border-border px-5 py-2.5 text-sm font-medium hover:border-accent"
            >
              LinkedIn
            </a>
          </div>
        </div>
      </section>

      <section id="work" className="mx-auto max-w-5xl scroll-mt-8 px-6">
        <h2 className="font-display text-3xl font-semibold tracking-tight">Selected work</h2>
        <p className="mt-2 text-muted">Each one has a short case study: the problem, what I built, and the decisions that mattered.</p>
        <div className="mt-8 grid gap-5 md:grid-cols-2">
          {featured.map((project) => (
            <ProjectCard key={project.slug} project={project} />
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

      <section id="about" className="mx-auto mt-24 grid max-w-5xl scroll-mt-8 gap-12 px-6 md:grid-cols-[1fr_1.2fr]">
        <div>
          <h2 className="font-display text-3xl font-semibold tracking-tight">About</h2>
          <div className="mt-5 space-y-4 text-muted">
            <p>
              I study Computer Science at BRAC University in Dhaka. My thesis works with more than a
              hundred thousand social-media comments written in a mix of Bangla script, Banglish and
              English, which is where{" "}
              <Link href="/projects/khichuri/" className="text-text underline decoration-accent underline-offset-4">
                khichuri
              </Link>{" "}
              and the{" "}
              <Link href="/projects/banglaguard/" className="text-text underline decoration-accent underline-offset-4">
                labelling platform
              </Link>{" "}
              came from.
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

      <section id="contact" className="mx-auto mt-24 max-w-5xl scroll-mt-8 px-6">
        <div className="rounded-2xl border border-border bg-surface p-8 sm:p-12">
          <h2 className="font-display text-3xl font-semibold tracking-tight">Let&apos;s talk</h2>
          <p className="mt-3 max-w-xl text-muted">
            I&apos;m looking for software engineering roles. The quickest way to reach me is LinkedIn; my
            code is on GitHub.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <a
              href="https://www.linkedin.com/in/shahariarakram"
              className="rounded-full bg-text px-5 py-2.5 text-sm font-medium text-bg transition-opacity hover:opacity-85"
            >
              Message me on LinkedIn
            </a>
            <a
              href="https://github.com/FinexSSS"
              className="rounded-full border border-border px-5 py-2.5 text-sm font-medium hover:border-accent"
            >
              github.com/FinexSSS
            </a>
          </div>
        </div>
      </section>
    </>
  );
}
