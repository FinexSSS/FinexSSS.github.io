import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ViewTransition } from "react";

import Cover, { hasCover } from "@/components/Cover";
import { bySlug, media, projects } from "@/content/projects";

export const dynamicParams = false;

export function generateStaticParams() {
  return projects.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: PageProps<"/projects/[slug]">): Promise<Metadata> {
  const project = bySlug((await params).slug);
  return project ? { title: project.name, description: project.tagline } : {};
}

export default async function ProjectPage({ params }: PageProps<"/projects/[slug]">) {
  const project = bySlug((await params).slug);
  if (!project) notFound();

  const index = projects.indexOf(project);
  const shot = media[project.slug];
  const next = projects[(index + 1) % projects.length];

  return (
    <article className="mx-auto max-w-3xl px-6 pt-10">
      <Link href="/work/#work" className="-ml-1 inline-flex min-h-11 items-center px-1 text-sm text-muted hover:text-text">
        ← All work
      </Link>

      <p className="mt-10 text-xs uppercase tracking-widest text-muted">
        {project.kind} · {project.year}
      </p>
      {/* The name, and below the lead picture, carry over from the card or the street's story. */}
      <ViewTransition name={`title-${project.slug}`} share="morph" default="none">
        <h1 className="mt-3 font-display text-5xl font-semibold tracking-tight">
          {project.name}
          {project.nameBn && (
            <span lang="bn" className="ml-3 font-bangla text-4xl font-normal text-accent">
              {project.nameBn}
            </span>
          )}
        </h1>
      </ViewTransition>
      <p className="mt-4 text-xl text-muted">{project.tagline}</p>

      {hasCover(project.slug) && (
        <ViewTransition name={`hero-${project.slug}`} share="morph" default="none">
          <div className="mt-8 overflow-hidden rounded-2xl border border-border bg-surface">
            <Cover slug={project.slug} className="block aspect-[16/9] w-full" />
          </div>
        </ViewTransition>
      )}

      {shot && (
        <figure className="mt-8">
          {shot.kind === "image" ? (
            // Without a cover, the screenshot is the lead picture (and is loaded straight away).
            <ViewTransition name={hasCover(project.slug) ? undefined : `hero-${project.slug}`} share="morph" default="none">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={shot.src}
                width={shot.width}
                height={shot.height}
                alt={shot.alt}
                loading={hasCover(project.slug) ? "lazy" : "eager"}
                className="w-full rounded-2xl border border-border"
              />
            </ViewTransition>
          ) : (
            <pre className="overflow-x-auto rounded-2xl border border-border bg-surface p-5 font-mono text-[13px] leading-relaxed">
              {shot.text}
            </pre>
          )}
          <figcaption className="mt-2 text-sm text-muted">{shot.caption}</figcaption>
        </figure>
      )}

      {project.metric && (
        <p className="mt-8 flex flex-col gap-1 border-l-2 border-accent pl-5 sm:flex-row sm:items-baseline sm:gap-4">
          <span className="shrink-0 whitespace-nowrap font-mono text-4xl font-medium text-accent">
            {project.metric.value}
          </span>
          <span className="text-muted">{project.metric.label}</span>
        </p>
      )}

      {project.links.length > 0 && (
        <div className="mt-8 flex flex-wrap gap-3">
          {project.links.map((link, i) => (
            <a
              key={link.href}
              href={link.href}
              className={
                i === 0
                  ? "inline-flex min-h-11 items-center rounded-full bg-text px-5 text-sm font-medium text-bg transition-opacity hover:opacity-85"
                  : "inline-flex min-h-11 items-center rounded-full border border-border px-5 text-sm font-medium hover:border-accent"
              }
            >
              {link.label} ↗
            </a>
          ))}
        </div>
      )}

      <ul className="mt-8 flex flex-wrap gap-2" aria-label="Built with">
        {project.stack.map((tech) => (
          <li key={tech} className="rounded-full border border-border px-3 py-1 text-sm text-muted">
            {tech}
          </li>
        ))}
      </ul>

      <section className="mt-14">
        <h2 className="font-display text-2xl font-semibold">The problem</h2>
        <p className="mt-3 leading-relaxed text-muted">{project.problem}</p>
      </section>

      <section className="mt-10">
        <h2 className="font-display text-2xl font-semibold">What I built</h2>
        <ul className="mt-3 list-disc space-y-2 pl-5 leading-relaxed text-muted marker:text-accent">
          {project.built.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </section>

      {project.decisions.length > 0 && (
        <section className="mt-10">
          <h2 className="font-display text-2xl font-semibold">Decisions worth mentioning</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 leading-relaxed text-muted marker:text-accent">
            {project.decisions.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
      )}

      <Link
        href={`/projects/${next.slug}/`}
        className="mt-16 flex items-center justify-between rounded-2xl border border-border bg-surface p-6 hover:border-accent"
      >
        <span>
          <span className="block text-xs uppercase tracking-widest text-muted">Next project</span>
          <span className="mt-1 block font-display text-xl font-semibold">{next.name}</span>
        </span>
        <span aria-hidden="true" className="text-2xl text-accent">
          →
        </span>
      </Link>
    </article>
  );
}
