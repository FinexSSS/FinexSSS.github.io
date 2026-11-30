import type { Metadata } from "next";
import Link from "next/link";

import Landing from "@/components/Landing";
import { projects } from "@/content/projects";

export const metadata: Metadata = {
  title: { absolute: "Shahariar Akram" },
  description:
    "Shahariar Akram, Computer Science student at BRAC University: ride a rickshaw down a Dhaka street at night where every lit shop is a project, or read them as pages.",
};

export default function Home() {
  return (
    <>
      {/* For screen readers, search engines and anyone without JavaScript: the same projects, as links. */}
      <div className="sr-only">
        <h1>Shahariar Akram</h1>
        <p>A small 3D street to ride through. Every lit shop is something I built.</p>
        <p>
          <Link href="/work/">All projects as a list</Link>
        </p>
        <ul>
          {projects.map((p) => (
            <li key={p.slug}>
              <Link href={`/projects/${p.slug}/`}>
                {p.name}: {p.tagline}
              </Link>
            </li>
          ))}
        </ul>
      </div>
      <noscript>
        <p className="p-6">
          <Link href="/work/">See the projects as a list</Link>
        </p>
      </noscript>
      <Landing />
    </>
  );
}
