"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { wakeAudio } from "@/components/game/audio";
import GameLoader, { preloadGame } from "@/components/game/GameLoader";

type Mode = "choose" | "loading" | "riding";

/** Where a click happened, or the middle of the button when it came from the keyboard. */
function origin(e: React.MouseEvent<HTMLElement>) {
  if (e.clientX || e.clientY) return { x: e.clientX, y: e.clientY };
  const r = e.currentTarget.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

/**
 * The front door: a photo of the street and a choice. Riding loads the 3D street behind the
 * photo and fades into it; reading wipes the page into the site's paper colour and goes there.
 * Visitors who only want the site never download the 3D street.
 */
export default function Landing() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("choose");
  const wipe = useRef<HTMLDivElement>(null);

  const ride = useCallback(() => {
    wakeAudio();
    preloadGame();
    setMode("loading");
  }, []);
  const ready = useCallback(() => setMode("riding"), []);

  const toSite = useCallback(
    (x: number, y: number) => {
      const el = wipe.current;
      if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        router.push("/work/");
        return;
      }
      const r = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
      el.style.visibility = "visible";
      el.animate([{ clipPath: `circle(0px at ${x}px ${y}px)` }, { clipPath: `circle(${r}px at ${x}px ${y}px)` }], {
        duration: 650,
        easing: "cubic-bezier(0.7, 0, 0.25, 1)",
        fill: "forwards",
      }).finished.then(() => router.push("/work/"));
    },
    [router],
  );

  useEffect(() => {
    router.prefetch("/work/");
    // Arriving from the site's "Ride" link: skip the choice.
    const id = requestAnimationFrame(() => {
      if (new URLSearchParams(window.location.search).has("ride")) ride();
    });
    return () => cancelAnimationFrame(id);
  }, [router, ride]);

  const card =
    "group flex flex-col items-start gap-1 rounded-2xl border p-4 text-left sm:min-h-[7.5rem] sm:gap-1.5 sm:p-5 backdrop-blur-md transition duration-300 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#ffcf6e] motion-reduce:transition-none motion-reduce:hover:translate-y-0";

  return (
    <div className="fixed inset-0 overflow-hidden bg-[#060a15] text-[#f3ead7]">
      {mode !== "choose" && <GameLoader onReady={ready} onSite={toSite} />}

      {/* A photo of the street, until the live street is ready to take its place. */}
      <div
        aria-hidden="true"
        className={`absolute inset-0 transition-opacity duration-[1200ms] ease-out ${mode === "riding" ? "pointer-events-none opacity-0" : "opacity-100"}`}
      >
        <picture>
          <source media="(orientation: portrait)" srcSet="/street-portrait.webp" />
          <img src="/street.webp" alt="" className="poster-drift absolute inset-0 h-full w-full object-cover" fetchPriority="high" />
        </picture>
        <div className="absolute inset-0 bg-gradient-to-t from-[#060a15] via-[#060a15]/55 to-[#060a15]/10 sm:bg-gradient-to-r sm:from-[#060a15]/95 sm:via-[#060a15]/55 sm:to-transparent" />
      </div>

      {/* The choice. */}
      <div
        className={`absolute inset-0 flex items-end transition duration-500 ease-out sm:items-center ${
          mode === "choose" ? "opacity-100" : "pointer-events-none translate-y-3 opacity-0"
        }`}
      >
        <div className="w-full max-w-[42rem] px-6 pt-6 pb-8 sm:px-12 sm:py-12">
          <p className="font-mono text-[12px] uppercase tracking-[0.2em] text-[#ffcf6e]">Dhaka, after dark</p>
          <h1 className="mt-3 font-display text-[2.7rem] leading-[1.02] font-semibold tracking-tight sm:text-[4.2rem]">
            Shahariar Akram
          </h1>
          <p className="mt-3 max-w-[34rem] text-[0.98rem] leading-relaxed text-[#d9d2c3] sm:mt-4 sm:text-[1.1rem]">
            Computer Science student at BRAC University. I build systems tools in Rust, language tools for{" "}
            <span lang="bn" className="font-bangla">
              বাংলা
            </span>
            , and web apps.
          </p>
          <p className="mt-6 text-[12px] uppercase tracking-[0.16em] text-[#a9a294] sm:mt-9">How would you like to look around?</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={ride}
              onPointerEnter={preloadGame}
              onFocus={preloadGame}
              className={`${card} border-[#ffcf6e]/50 bg-[#ffcf6e]/12 hover:border-[#ffcf6e] hover:bg-[#ffcf6e]/18`}
            >
              <span className="text-[1.15rem] font-semibold text-[#ffe2a3]">Ride through the street →</span>
              <span className="text-[14px] leading-snug text-[#d9d2c3]">
                A 3D night ride. Every lit shop is a project, and passengers ask to be taken to them.
              </span>
              <span className="mt-auto pt-1 font-mono text-[11px] text-[#a9a294]">keys or touch · 3 to 6 MB</span>
            </button>
            <button
              type="button"
              onClick={(e) => {
                const o = origin(e);
                toSite(o.x, o.y);
              }}
              className={`${card} border-white/20 bg-white/[0.06] hover:border-white/50 hover:bg-white/10`}
            >
              <span className="text-[1.15rem] font-semibold">Read the portfolio →</span>
              <span className="text-[14px] leading-snug text-[#d9d2c3]">The same projects as pages: screenshots, write-ups and links.</span>
              <span className="mt-auto pt-1 font-mono text-[11px] text-[#a9a294]">quick on any connection</span>
            </button>
          </div>
        </div>
      </div>

      {/* While the street loads behind the photo. */}
      {mode === "loading" && (
        <div className="absolute inset-x-0 bottom-10 flex flex-col items-center gap-3" role="status">
          <p className="font-mono text-[13px] text-[#d9d2c3]">lighting the street…</p>
          <span className="h-0.5 w-40 overflow-hidden rounded-full bg-white/15">
            <span className="block h-full w-1/3 animate-[loading_1.1s_ease-in-out_infinite] rounded-full bg-[#ffcf6e]" />
          </span>
        </div>
      )}

      {/* The wipe into the site: the site's own paper colour, growing from where you clicked. */}
      <div ref={wipe} aria-hidden="true" className="pointer-events-none invisible fixed inset-0 z-[70] bg-bg" />
    </div>
  );
}
