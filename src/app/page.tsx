import type { Metadata } from "next";
import Link from "next/link";

import GameLoader from "@/components/game/GameLoader";
import { projects } from "@/content/projects";

export const metadata: Metadata = {
  title: { absolute: "Shahariar Akram · a night ride through my projects" },
  description:
    "Ride a rickshaw down a Dhaka street at night; every lit shop is a project by Shahariar Akram. Or read them as a list.",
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
      <GameLoader />
    </>
  );
}
