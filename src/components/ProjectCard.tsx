import Link from "next/link";
import { ViewTransition } from "react";

import Cover, { hasCover } from "@/components/Cover";
import type { Project } from "@/content/projects";

export default function ProjectCard({ project, wide = false }: { project: Project; wide?: boolean }) {
  const demo = project.links.find((link) => link.label.startsWith("Live"));

  return (
    <article
      className={`group relative flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-surface transition-colors hover:border-accent ${
        wide ? "md:flex-row" : ""
      }`}
    >
      {hasCover(project.slug) && (
        <div
          className={`overflow-hidden border-b border-border bg-bg/70 ${
            wide ? "md:flex md:w-[58%] md:shrink-0 md:items-center md:border-r md:border-b-0" : ""
          }`}
        >
          {/* The cover carries over into the project's page. */}
          <ViewTransition name={`hero-${project.slug}`} share="morph" default="none">
            <Cover
              slug={project.slug}
              className="block aspect-[16/9] h-full w-full transition-transform duration-700 ease-out motion-safe:group-hover:scale-[1.03]"
            />
          </ViewTransition>
        </div>
      )}
      <div className={`flex flex-1 flex-col p-5 sm:p-6 ${wide ? "md:justify-center md:p-8" : ""}`}>
        <div className="flex items-center justify-between text-xs uppercase tracking-widest text-muted">
          <span>{project.kind}</span>
          <span>{project.year}</span>
        </div>
        <h3 className={`mt-4 font-display font-semibold tracking-tight ${wide ? "text-3xl" : "text-2xl"}`}>
          {/* The link covers the whole card, so the card is one big tap target. */}
          <Link href={`/projects/${project.slug}/`} className="after:absolute after:inset-0 after:z-1 after:rounded-2xl">
            {project.name}
            {project.nameBn && " "}
            {project.nameBn && (
              <span lang="bn" className="ml-1 font-bangla text-xl font-normal text-accent">
                {project.nameBn}
              </span>
            )}
          </Link>
        </h3>
        <p className="mt-2 text-muted">{project.tagline}</p>
        {project.metric && (
          <p className="mt-5 flex items-baseline gap-3">
            <span className="shrink-0 whitespace-nowrap font-mono text-3xl font-medium text-accent">
              {project.metric.value}
            </span>
            <span className="text-sm leading-snug text-muted">{project.metric.label}</span>
          </p>
        )}
        <ul className="mt-5 flex flex-wrap gap-2" aria-label="Built with">
          {project.stack.slice(0, 4).map((tech) => (
            <li key={tech} className="rounded-full border border-border px-3 py-1 text-xs text-muted">
              {tech}
            </li>
          ))}
        </ul>
        <div className="mt-auto flex flex-wrap items-center justify-between gap-x-6 pt-4 text-sm font-medium">
          <span aria-hidden="true" className="inline-flex min-h-11 items-center text-accent">
            Read the case study{" "}
            <span className="ml-1 inline-block transition-transform group-hover:translate-x-1">→</span>
          </span>
          {demo && (
            <a
              href={demo.href}
              className="relative z-10 inline-flex min-h-11 items-center underline decoration-accent underline-offset-4 hover:text-accent"
            >
              {demo.label} ↗<span className="sr-only">: {project.name}</span>
            </a>
          )}
        </div>
      </div>
    </article>
  );
}
