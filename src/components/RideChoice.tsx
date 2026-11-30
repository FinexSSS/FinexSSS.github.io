"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";

import { wakeAudio } from "@/components/game/audio";
import GameLoader, { preloadGame } from "@/components/game/GameLoader";
import LetterField from "@/components/LetterField";

type Mode = "idle" | "entering" | "riding" | "leaving";

/** Where a click happened, or the middle of the element when it came from the keyboard. */
function originOf(e: {
  clientX: number;
  clientY: number;
  currentTarget: Element;
}) {
  if (e.clientX || e.clientY) return { x: e.clientX, y: e.clientY };
  const r = e.currentTarget.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

const reducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Grow `el` as a circle from (x, y) until it covers the screen. */
function grow(el: HTMLElement, x: number, y: number, ms: number) {
  const r = Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y),
  );
  el.style.visibility = "visible";
  el.style.opacity = "1";
  if (reducedMotion()) {
    el.style.clipPath = "none";
    return Promise.resolve();
  }
  return el
    .animate(
      [
        { clipPath: `circle(0px at ${x}px ${y}px)` },
        { clipPath: `circle(${r}px at ${x}px ${y}px)` },
      ],
      {
        duration: ms,
        easing: "cubic-bezier(0.7, 0, 0.25, 1)",
        fill: "forwards",
      },
    )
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
  return el
    .animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: ms,
      easing: "ease-out",
      fill: "forwards",
    })
    .finished.then(done);
}

const noSubscribe = () => () => {};

/** Lets the header's "Ride" link start the ride when already on this page. */
export const RIDE_EVENT = "ride:start";

/**
 * The hero's choice: ride through the 3D street, or read on. Riding lets night fall over the page
 * from where you clicked, loads the street behind it, then fades into it. Leaving wipes back to
 * the site's paper colour and lands on the projects. Readers never download the street.
 */
export default function RideChoice() {
  const [mode, setMode] = useState<Mode>("idle");
  // The street and its overlays live directly in <body>: the page's entrance animation moves its
  // wrapper with a transform, which would pin anything "fixed" inside it to the page, not the screen.
  const body = useSyncExternalStore(
    noSubscribe,
    () => document.body,
    () => null,
  );
  const night = useRef<HTMLDivElement>(null);
  const paper = useRef<HTMLDivElement>(null);

  const ride = useCallback((at?: { x: number; y: number }) => {
    wakeAudio();
    preloadGame();
    setMode("entering");
    const el = night.current;
    if (!el) return;
    void grow(
      el,
      at?.x ?? window.innerWidth / 2,
      at?.y ?? window.innerHeight / 2,
      at ? 750 : 1,
    );
  }, []);

  const ready = useCallback(() => {
    const el = night.current;
    setMode("riding");
    if (el) void fadeOut(el, 1000);
  }, []);

  const leave = useCallback((x: number, y: number) => {
    const el = paper.current;
    setMode("leaving");
    const finish = () => {
      setMode("idle");
      document
        .getElementById("work")
        ?.scrollIntoView({ behavior: "instant" as ScrollBehavior });
      if (el) void fadeOut(el, 550);
    };
    if (el) void grow(el, x, y, 650).then(finish);
    else finish();
  }, []);

  // Keep the page still while the street is up.
  useEffect(() => {
    const busy = mode !== "idle";
    document.documentElement.style.overflow = busy ? "hidden" : "";
    return () => {
      document.documentElement.style.overflow = "";
    };
  }, [mode]);

  // Arriving with ?ride (the "Ride" link on other pages), or the header's link on this page.
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      const url = new URL(window.location.href);
      if (url.searchParams.has("ride")) {
        url.searchParams.delete("ride");
        window.history.replaceState(
          window.history.state,
          "",
          url.pathname + url.search + url.hash,
        );
        ride();
      }
    });
    const onRide = () => ride();
    window.addEventListener(RIDE_EVENT, onRide);
    return () => {
      cancelAnimationFrame(id);
      window.removeEventListener(RIDE_EVENT, onRide);
    };
  }, [ride]);

  const showGame =
    mode === "entering" || mode === "riding" || mode === "leaving";

  return (
    <>
      <div className="mt-10 grid max-w-3xl gap-4 sm:grid-cols-[1.15fr_1fr]">
        <button
          type="button"
          onClick={(e) => ride(originOf(e))}
          onPointerEnter={preloadGame}
          onFocus={preloadGame}
          className="group relative overflow-hidden rounded-2xl bg-[#0b1020] p-6 text-left text-[#f3ead7] shadow-[0_18px_50px_-20px_rgba(10,16,32,0.7)] transition duration-300 hover:-translate-y-0.5 hover:shadow-[0_24px_60px_-20px_rgba(10,16,32,0.85)] motion-reduce:transition-none motion-reduce:hover:translate-y-0"
        >
          {/* A little street at night: lamps along the bottom, glowing brighter on hover. */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-16"
          >
            <span className="absolute inset-x-0 bottom-0 h-px bg-[#ffcf6e]/25" />
            {[8, 26, 44, 62, 80, 96].map((left) => (
              <span
                key={left}
                className="absolute bottom-3 h-2 w-2 rounded-full bg-[#ffd890] opacity-70 shadow-[0_0_14px_5px_rgba(255,200,110,0.35)] transition-opacity duration-500 group-hover:opacity-100"
                style={{ left: `${left}%` }}
              />
            ))}
          </span>
          <span lang="bn" className="block font-bangla text-sm text-[#ffcf6e]">
            রাতের ঢাকা
          </span>
          <span className="mt-1 block font-display text-2xl font-semibold">
            Ride through Dhaka at{" "}
            <span className="whitespace-nowrap">night →</span>
          </span>
          <span className="mt-2 block max-w-[30ch] pb-10 text-sm leading-relaxed text-[#cfc8b9]">
            A 3D street where every lit shop is a project, and passengers ask to
            be taken to them.
          </span>
          <span className="absolute right-6 bottom-6 font-mono text-[11px] text-[#a9a294]">
            keys or touch · 3 to 6 MB
          </span>
        </button>
        <a
          href="#work"
          className="group flex flex-col rounded-2xl border border-border bg-surface p-6 transition duration-300 hover:-translate-y-0.5 hover:border-accent motion-reduce:transition-none motion-reduce:hover:translate-y-0"
        >
          <span className="text-sm text-muted">or</span>
          <span className="mt-1 font-display text-2xl font-semibold">
            Read the portfolio ↓
          </span>
          <span className="mt-2 text-sm leading-relaxed text-muted">
            The same projects as pages: write-ups, screenshots and links.
          </span>
        </a>
      </div>

      {body &&
        createPortal(
          <>
            {showGame && (
              <div className="fixed inset-0 z-[55]">
                <GameLoader onReady={ready} onSite={leave} />
              </div>
            )}

            {/* Night falling over the page while the street loads; the hero's letters come along. */}
            <div
              ref={night}
              aria-hidden={mode !== "entering"}
              className="invisible fixed inset-0 z-[60] flex flex-col items-center justify-center gap-3 bg-[#060a15] text-[#d9d2c3]"
            >
              {mode === "entering" && <LetterField />}
              {mode === "entering" && (
                <div
                  className="relative flex flex-col items-center gap-3"
                  role="status"
                >
                  <p className="font-mono text-[13px]">lighting the street…</p>
                  <span className="h-0.5 w-40 overflow-hidden rounded-full bg-white/15">
                    <span className="block h-full w-1/3 animate-[loading_1.1s_ease-in-out_infinite] rounded-full bg-[#ffcf6e]" />
                  </span>
                </div>
              )}
            </div>

            {/* Back to the page: the site's own paper colour, growing from the button. */}
            <div
              ref={paper}
              aria-hidden="true"
              className="pointer-events-none invisible fixed inset-0 z-[60] bg-bg"
            />
          </>,
          body,
        )}
    </>
  );
}
