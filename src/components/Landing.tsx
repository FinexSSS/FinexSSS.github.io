"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

import { wakeAudio } from "@/components/game/audio";
import GameLoader, { preloadGame } from "@/components/game/GameLoader";
import LetterField from "@/components/LetterField";

type Mode = "idle" | "entering" | "riding" | "leaving" | "reading";

/** Where a click happened, or the middle of the element when it came from the keyboard. */
function originOf(e: { clientX: number; clientY: number; currentTarget: Element }) {
  if (e.clientX || e.clientY) return { x: e.clientX, y: e.clientY };
  const r = e.currentTarget.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const EASE = "cubic-bezier(0.7, 0, 0.25, 1)";

/** Grow `el` as a circle from (x, y) until it covers the screen. */
function grow(el: HTMLElement, x: number, y: number, ms: number) {
  const r = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  el.style.visibility = "visible";
  el.style.opacity = "1";
  if (reducedMotion()) {
    el.style.clipPath = "none";
    return Promise.resolve();
  }
  return el
    .animate([{ clipPath: `circle(0px at ${x}px ${y}px)` }, { clipPath: `circle(${r}px at ${x}px ${y}px)` }], {
      duration: ms,
      easing: EASE,
      fill: "forwards",
    })
    .finished.then(() => undefined);
}

function fadeOut(el: HTMLElement, ms: number) {
  const done = () => {
    el.getAnimations().forEach((a) => a.cancel());
    el.style.visibility = "hidden";
  };
  if (reducedMotion()) {
    done();
    return Promise.resolve();
  }
  return el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms, easing: "ease-out", fill: "forwards" }).finished.then(done);
}

const noSubscribe = () => () => {};

/**
 * The front door: Bangla letters drifting behind the name, and a choice. Riding lets night fall
 * over the page from where you clicked, loads the street behind it and fades into it. Reading
 * sends the name up into the site's header and opens the projects. Readers never download the
 * street.
 */
export default function Landing() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("idle");
  // The street and its overlays live directly in <body>, clear of any transformed ancestor.
  const body = useSyncExternalStore(noSubscribe, () => document.body, () => null);
  const night = useRef<HTMLDivElement>(null);
  const paper = useRef<HTMLDivElement>(null);
  const name = useRef<HTMLHeadingElement>(null);
  const rest = useRef<HTMLDivElement>(null);
  const letters = useRef<HTMLDivElement>(null);

  const busy = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const ride = useCallback((at?: { x: number; y: number }) => {
    if (busy.current) return;
    busy.current = true;
    wakeAudio();
    preloadGame();
    setMode("entering");
    const el = night.current;
    if (el) void grow(el, at?.x ?? window.innerWidth / 2, at?.y ?? window.innerHeight / 2, at ? 750 : 1);
  }, []);

  const ready = useCallback(() => {
    setMode("riding");
    if (night.current) void fadeOut(night.current, 1000);
  }, []);

  // Out of the street: the site's paper colour grows from the button, then the projects.
  const leave = useCallback(
    (x: number, y: number) => {
      setMode("leaving");
      const el = paper.current;
      const go = () => router.push("/work/");
      if (el) void grow(el, x, y, 650).then(go);
      else go();
    },
    [router],
  );

  // To the site: the name rises into the header's place, the rest fades, the projects appear.
  const read = useCallback(() => {
    if (busy.current) return;
    busy.current = true;
    setMode("reading");
    const go = () => router.push("/work/");
    const h = name.current;
    if (!h || reducedMotion()) return go();
    const r = h.getBoundingClientRect();
    const size = parseFloat(getComputedStyle(h).fontSize) || 96;
    // The site header: max-w-5xl (64rem) centred, 1.5rem padding, the name in 1.125rem type.
    const left = Math.max(0, (window.innerWidth - 1024) / 2) + 24;
    const top = window.innerWidth >= 640 ? 20 : 16;
    const scale = 18 / size;
    h.animate([{ transform: "none" }, { transform: `translate(${left - r.left}px, ${top - r.top}px) scale(${scale})` }], {
      duration: 700,
      easing: EASE,
      fill: "forwards",
    });
    for (const el of [rest.current, letters.current]) {
      el?.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(10px)" }], {
        duration: 380,
        easing: "ease-in",
        fill: "forwards",
      });
    }
    timer.current = setTimeout(go, 640);
  }, [router]);

  // Keep the page still while the street is up.
  useEffect(() => {
    const busy = mode === "entering" || mode === "riding" || mode === "leaving";
    document.documentElement.style.overflow = busy ? "hidden" : "";
    return () => {
      document.documentElement.style.overflow = "";
    };
  }, [mode]);

  // Arriving with ?ride (the site's "Ride" link): straight into the street.
  useEffect(() => {
    router.prefetch("/work/");
    const id = requestAnimationFrame(() => {
      const url = new URL(window.location.href);
      if (!url.searchParams.has("ride")) return;
      url.searchParams.delete("ride");
      window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
      ride();
    });
    return () => cancelAnimationFrame(id);
  }, [router, ride]);

  const showGame = mode === "entering" || mode === "riding" || mode === "leaving";

  return (
    <main className="relative min-h-[100svh] overflow-hidden bg-bg text-text">
      <div ref={letters} className="absolute inset-0">
        <LetterField />
      </div>
      <div className="relative mx-auto flex min-h-[100svh] max-w-5xl flex-col justify-center px-6 py-14">
        <h1 ref={name} className="origin-top-left font-display text-[3.4rem] leading-[1.02] font-semibold tracking-tight sm:text-8xl">
          Shahariar Akram
        </h1>
        <div ref={rest}>
          <p className="mt-5 max-w-2xl text-lg text-muted">
            Computer Science at BRAC University, Dhaka. I build systems tools in Rust, language tools for{" "}
            <span lang="bn" className="font-bangla">
              বাংলা
            </span>
            , and web apps.
          </p>
          <div className="mt-10 grid max-w-3xl gap-4 sm:grid-cols-[1.15fr_1fr]">
            <button
              type="button"
              onClick={(e) => ride(originOf(e))}
              onPointerEnter={preloadGame}
              onFocus={preloadGame}
              className="group relative overflow-hidden rounded-2xl bg-[#0b1020] p-6 text-left text-[#f3ead7] shadow-[0_18px_50px_-20px_rgba(10,16,32,0.7)] transition duration-300 hover:-translate-y-0.5 hover:shadow-[0_24px_60px_-20px_rgba(10,16,32,0.85)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent motion-reduce:transition-none motion-reduce:hover:translate-y-0"
            >
              {/* A little street at night: lamps along the bottom, glowing brighter on hover. */}
              <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-16">
                <span className="absolute inset-x-0 bottom-0 h-px bg-[#ffcf6e]/25" />
                {[10, 36, 62, 88].map((x) => (
                  <span
                    key={x}
                    className="absolute bottom-3 h-2 w-2 rounded-full bg-[#ffd890] opacity-70 shadow-[0_0_14px_5px_rgba(255,200,110,0.35)] transition-opacity duration-500 group-hover:opacity-100"
                    style={{ left: `${x}%` }}
                  />
                ))}
              </span>
              <span lang="bn" className="block font-bangla text-sm text-[#ffcf6e]">
                রাতের ঢাকা
              </span>
              <span className="mt-1 block font-display text-2xl font-semibold">
                Ride through Dhaka at <span className="whitespace-nowrap">night →</span>
              </span>
              <span className="mt-2 block max-w-[30ch] pb-10 text-sm leading-relaxed text-[#cfc8b9]">
                A 3D street where every lit shop is a project, and passengers ask to be taken to them.
              </span>
              <span className="absolute right-6 bottom-6 font-mono text-[11px] text-[#a9a294]">keys or touch · 3 to 6 MB</span>
            </button>
            <Link
              href="/work/"
              onClick={(e) => {
                // A plain click animates; a new tab or window works as a normal link.
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                e.preventDefault();
                read();
              }}
              className="group flex flex-col rounded-2xl border border-border bg-surface p-6 text-left transition duration-300 hover:-translate-y-0.5 hover:border-accent focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent motion-reduce:transition-none motion-reduce:hover:translate-y-0"
            >
              <span className="text-sm text-muted">or</span>
              <span className="mt-1 font-display text-2xl font-semibold">Read the portfolio →</span>
              <span className="mt-2 text-sm leading-relaxed text-muted">The same projects as pages: write-ups, screenshots and links.</span>
            </Link>
          </div>
          <ul className="mt-8 flex flex-wrap gap-x-6 text-sm font-medium">
            <li>
              <a href="https://github.com/FinexSSS" className="inline-flex min-h-11 items-center underline decoration-accent underline-offset-4 hover:text-accent">
                GitHub
              </a>
            </li>
            <li>
              <a href="https://www.linkedin.com/in/shahariarakram" className="inline-flex min-h-11 items-center underline decoration-accent underline-offset-4 hover:text-accent">
                LinkedIn
              </a>
            </li>
          </ul>
        </div>
      </div>

      {body &&
        createPortal(
          <>
            {showGame && (
              <div className="fixed inset-0 z-[55]">
                <GameLoader onReady={ready} onSite={leave} />
              </div>
            )}
            {/* Night falling over the page while the street loads; the letters come along. */}
            <div
              ref={night}
              aria-hidden={mode !== "entering"}
              className="invisible fixed inset-0 z-[60] flex flex-col items-center justify-center gap-3 bg-[#060a15] text-[#d9d2c3]"
            >
              {mode === "entering" && <LetterField />}
              {mode === "entering" && (
                <div className="relative flex flex-col items-center gap-3" role="status">
                  <p className="font-mono text-[13px]">lighting the street…</p>
                  <span className="h-0.5 w-40 overflow-hidden rounded-full bg-white/15">
                    <span className="block h-full w-1/3 animate-[loading_1.1s_ease-in-out_infinite] rounded-full bg-[#ffcf6e]" />
                  </span>
                </div>
              )}
            </div>
            {/* Back out: the site's own paper colour, growing from the button. */}
            <div ref={paper} aria-hidden="true" className="pointer-events-none invisible fixed inset-0 z-[60] bg-bg" />
          </>,
          body,
        )}
    </main>
  );
}
