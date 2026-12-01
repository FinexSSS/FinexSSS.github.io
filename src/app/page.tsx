import type { Metadata } from "next";
import Link from "next/link";

import Landing from "@/components/Landing";
import { projects } from "@/content/projects";

export const metadata: Metadata = {
  title: { absolute: "Shahariar Akram" },
  description:
    "Shahariar Akram, Computer Science student at BRAC University, Dhaka: systems tools in Rust, language tools for Bangla, and web apps. Read the projects, or ride a rickshaw through a 3D Dhaka street where each lit shop is one.",
  alternates: { canonical: "/" },
};

export default function Home() {
  return (
    <>
      <Landing />
      {/* The projects as plain links, for screen readers, search engines and anyone without JavaScript. */}
      <nav aria-label="Projects" className="sr-only">
        <Link href="/work/">All projects</Link>
        <ul>
          {projects.map((p) => (
            <li key={p.slug}>
              <Link href={`/projects/${p.slug}/`}>
                {p.name}: {p.tagline}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}
