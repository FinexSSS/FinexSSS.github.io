import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import MediaBlock from "@/components/MediaBlock";
import { bySlug, media, numberOf, projects } from "@/content/projects";

export const dynamicParams = false;

export function generateStaticParams() {
  return projects.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: PageProps<"/projects/[slug]">): Promise<Metadata> {
  const project = bySlug((await params).slug);
  return project ? { title: project.name, description: project.tagline } : {};
}

const label = "font-mono text-[12px] uppercase tracking-[0.08em] text-faint";

export default async function ProjectPage({ params }: PageProps<"/projects/[slug]">) {
  const project = bySlug((await params).slug);
  if (!project) notFound();

  const index = projects.indexOf(project);
  const next = projects[(index + 1) % projects.length];
  const m = media[project.slug];

  const sections: [string, string, string[] | string][] = [
    ["1", "Why it exists", project.problem],
    ["2", "What it does", project.built],
    ["3", "How it works", project.decisions],
  ];

  return (
    <article className="mx-auto max-w-[1040px] px-5 sm:px-8">
      <Link href="/#work" className="link mt-4 inline-flex min-h-11 items-center font-mono text-[13px] text-muted">
        ← index
      </Link>

      <header className="mt-8 grid grid-cols-[2.5rem_minmax(0,1fr)] gap-x-4 md:grid-cols-[3rem_minmax(0,1fr)] md:gap-x-10">
        <span className="pt-3 font-mono text-[13px] text-faint">{numberOf(project)}</span>
        <div>
          <h1 className="text-[2.2rem] leading-tight font-semibold tracking-[-0.02em] sm:text-[2.8rem]">
            {project.name}
            {project.nameBn && (
              <span lang="bn" className="ml-3 font-bangla text-[1.6rem] font-normal text-muted sm:text-[2rem]">
                {project.nameBn}
              </span>
            )}
          </h1>
          <p className="mt-3 max-w-[60ch] text-[1.1rem] text-muted">{project.tagline}</p>

          <dl className="mt-8 grid grid-cols-[5.5rem_minmax(0,1fr)] gap-x-4 gap-y-2 border-t border-text pt-4 text-[15px]">
            <dt className={label}>year</dt>
            <dd>{project.year}</dd>
            <dt className={label}>type</dt>
            <dd>{project.kind}</dd>
            <dt className={label}>built with</dt>
            <dd>{project.stack.join(", ")}</dd>
            {project.metric && (
              <>
                <dt className={label}>result</dt>
                <dd>
                  <span className="font-mono text-accent">{project.metric.value}</span>{" "}
                  <span className="text-muted">{project.metric.label}</span>
                </dd>
              </>
            )}
            {project.links.length > 0 && (
              <>
                <dt className={label}>links</dt>
                <dd className="flex flex-wrap gap-x-5">
                  {project.links.map((l) => (
                    <a key={l.href} href={l.href} className="link inline-flex min-h-11 items-center sm:min-h-0">
                      {l.label} ↗
                    </a>
                  ))}
                </dd>
              </>
            )}
          </dl>
        </div>
      </header>

      {m && (
        <div className="mt-12 md:ml-[5.5rem]">
          <MediaBlock media={m} />
        </div>
      )}

      <div className="mt-14 space-y-12">
        {sections.map(([n, title, body]) =>
          body.length === 0 ? null : (
            <section
              key={n}
              className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-x-4 md:grid-cols-[3rem_minmax(0,1fr)] md:gap-x-10"
            >
              <span className="font-mono text-[13px] text-faint">{n}</span>
              <div className="max-w-[68ch]">
                <h2 className="text-[1.15rem] font-semibold">{title}</h2>
                {typeof body === "string" ? (
                  <p className="mt-3 text-muted">{body}</p>
                ) : (
                  <ul className="mt-3 space-y-3 text-muted">
                    {body.map((item) => (
                      <li key={item} className="grid grid-cols-[1.25rem_1fr]">
                        <span aria-hidden="true" className="text-faint">
                          –
                        </span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          ),
        )}
      </div>

      <Link
        href={`/projects/${next.slug}/`}
        className="group mt-20 grid grid-cols-[2.5rem_minmax(0,1fr)] gap-x-4 border-y border-rule py-6 md:grid-cols-[3rem_minmax(0,1fr)] md:gap-x-10"
      >
        <span className="font-mono text-[13px] text-faint">{numberOf(next)}</span>
        <span>
          <span className={label}>next</span>
          <span className="mt-1 block text-[1.2rem] font-semibold group-hover:text-accent">{next.name} →</span>
        </span>
      </Link>
    </article>
  );
}
