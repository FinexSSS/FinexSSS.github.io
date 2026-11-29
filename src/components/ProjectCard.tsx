import Link from "next/link";

import type { Project } from "@/content/projects";

export default function ProjectCard({ project }: { project: Project }) {
  return (
    <Link
      href={`/projects/${project.slug}/`}
      className="group flex flex-col rounded-2xl border border-border bg-surface p-6 transition-colors hover:border-accent"
    >
      <div className="flex items-center justify-between text-xs uppercase tracking-widest text-muted">
        <span>{project.kind}</span>
        <span>{project.year}</span>
      </div>
      <h3 className="mt-4 font-display text-2xl font-semibold tracking-tight">
        {project.name}
        {project.nameBn && (
          <span lang="bn" className="ml-2 font-bangla text-xl font-normal text-accent">
            {project.nameBn}
          </span>
        )}
      </h3>
      <p className="mt-2 text-muted">{project.tagline}</p>
      {project.metric && (
        <p className="mt-6 flex items-baseline gap-3">
          <span className="shrink-0 whitespace-nowrap font-mono text-3xl font-medium text-accent">
            {project.metric.value}
          </span>
          <span className="text-sm leading-snug text-muted">{project.metric.label}</span>
        </p>
      )}
      <ul className="mt-6 flex flex-wrap gap-2" aria-label="Built with">
        {project.stack.slice(0, 4).map((tech) => (
          <li key={tech} className="rounded-full border border-border px-3 py-1 text-xs text-muted">
            {tech}
          </li>
        ))}
      </ul>
      <span className="mt-auto pt-6 text-sm font-medium text-accent">
        Read the case study <span className="inline-block transition-transform group-hover:translate-x-1">→</span>
      </span>
    </Link>
  );
}
