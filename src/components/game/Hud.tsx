"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState, ViewTransition } from "react";

import { bySlug, media } from "@/content/projects";

import { bell, setMuted, setRainSound, wakeAudio } from "./audio";
import { accentOf } from "./Places";
import { askNearby, choose } from "./Passenger";
import { routeTo } from "./Scene";
import { getUi, input, rider, said, setUi, unlock, useUi, view } from "./state";
import { BOUNDS, FIREFLIES, PLACES, POND, RING, signOf } from "./world";

// Solid, not frosted: a backdrop blur over the moving street costs a full-screen blur every frame.
const glass = "border border-white/10 bg-[#0b1020]/[0.88] shadow-[0_8px_30px_rgba(0,0,0,0.4)]";

export function ringBell() {
  wakeAudio();
  bell();
  rider.bellAt = performance.now() / 1000;
  unlock("bell");
}

function Counter() {
  const ui = useUi();
  const all = ui.found.length === PLACES.length;
  return (
    <div className={`${glass} pointer-events-auto rounded-xl px-3 py-2.5 text-[#f3ead7] sm:px-4 sm:py-3`}>
      <p className="text-[12px] font-semibold tracking-[0.02em] sm:text-[13px]">Shahariar Akram</p>
      <p className={`mt-1 font-mono text-[12px] ${all ? "text-[#ffcf6e]" : "text-[#a9a294]"}`}>
        found {ui.found.length} of {PLACES.length}
        {ui.fireflies.length > 0 && ` · ${ui.fireflies.length}/${FIREFLIES.length} fireflies`}
      </p>
      {ui.rides > 0 && (
        <p className="mt-0.5 font-mono text-[12px] text-[#ffcf6e]">
          ৳{ui.earned} · {ui.rides} {ui.rides === 1 ? "ride" : "rides"}
        </p>
      )}
      <div className="mt-2 flex gap-1" aria-hidden="true">
        {PLACES.map((p) => (
          <span
            key={p.slug}
            className="h-1.5 w-2 rounded-full sm:w-3"
            style={{ background: ui.found.includes(p.slug) ? accentOf(p.slug) : "rgba(255,255,255,0.15)" }}
          />
        ))}
      </div>
    </div>
  );
}

/** A small map: found places by name colour, the rest as "?" until you get there. Tap to ride. */
function Minimap({ compact }: { compact: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const ui = useUi();
  const found = useRef(ui.found);
  const near = useRef(ui.near);
  useEffect(() => {
    found.current = ui.found;
    near.current = ui.near;
  }, [ui.found, ui.near]);
  const w = compact ? 150 : 220;
  const h = compact ? 104 : 150;
  const sx = w / (BOUNDS.x * 2 + 10);
  const sz = h / (BOUNDS.z * 2 + 10);
  const toMap = (x: number, z: number) => [w / 2 + x * sx, h / 2 + z * sz] as const;

  useEffect(() => {
    let frame = 0;
    let tick = 0;
    const draw = () => {
      // A third of the frames is plenty for a map this small.
      tick = (tick + 1) % 3;
      if (tick !== 0) {
        frame = requestAnimationFrame(draw);
        return;
      }
      const c = ref.current;
      const ctx = c?.getContext("2d");
      if (c && ctx) {
        const dpr = window.devicePixelRatio || 1;
        if (c.width !== w * dpr) {
          c.width = w * dpr;
          c.height = h * dpr;
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);
        ctx.strokeStyle = "rgba(255,255,255,0.22)";
        ctx.lineWidth = RING.width * sx;
        ctx.beginPath();
        ctx.roundRect(w / 2 - RING.halfX * sx, h / 2 - RING.halfZ * sz, RING.halfX * 2 * sx, RING.halfZ * 2 * sz, RING.radius * sx);
        ctx.stroke();
        ctx.fillStyle = "rgba(90,140,200,0.35)";
        ctx.beginPath();
        ctx.ellipse(w / 2, h / 2, POND.rx * sx, POND.rz * sz, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.font = `600 ${compact ? 8 : 10}px ui-monospace, monospace`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        for (const p of PLACES) {
          const [x, y] = toMap(p.x, p.z);
          const isFound = found.current.includes(p.slug);
          const isNear = near.current === p.slug;
          ctx.beginPath();
          ctx.arc(x, y, compact ? 4.5 : 6, 0, Math.PI * 2);
          ctx.fillStyle = isFound ? accentOf(p.slug) : "rgba(255,255,255,0.08)";
          ctx.fill();
          ctx.strokeStyle = isNear ? "#ffffff" : isFound ? "transparent" : "rgba(255,255,255,0.45)";
          ctx.lineWidth = isNear ? 2 : 1;
          ctx.stroke();
          if (!isFound) {
            ctx.fillStyle = "rgba(255,255,255,0.7)";
            ctx.fillText("?", x, y + 0.5);
          }
        }
        const trip = getUi().trip;
        if (trip) {
          const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 220);
          if (trip.phase === "waiting") {
            const [x, y] = toMap(trip.at.x, trip.at.z);
            ctx.fillStyle = "#ffcf6e";
            ctx.beginPath();
            ctx.arc(x, y, compact ? 3.5 : 4.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = `rgba(255,207,110,${0.3 + 0.5 * pulse})`;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(x, y, (compact ? 6 : 8) + pulse * 3, 0, Math.PI * 2);
            ctx.stroke();
          } else {
            const place = PLACES.find((q) => q.slug === trip.to);
            if (place) {
              const [x, y] = toMap(place.x, place.z);
              ctx.strokeStyle = accentOf(place.slug);
              ctx.globalAlpha = 0.45 + 0.55 * pulse;
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.arc(x, y, (compact ? 8 : 10) + pulse * 3, 0, Math.PI * 2);
              ctx.stroke();
              ctx.globalAlpha = 1;
            }
          }
        }
        const [rx, ry] = toMap(rider.x, rider.z);
        ctx.save();
        ctx.translate(rx, ry);
        ctx.rotate(-rider.heading + Math.PI);
        ctx.fillStyle = "#ffcf6e";
        ctx.beginPath();
        ctx.moveTo(0, -6);
        ctx.lineTo(4, 4);
        ctx.lineTo(-4, 4);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  });

  const onPick = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - r.left;
    const py = e.clientY - r.top;
    let best: string | null = null;
    let bestD = compact ? 16 : 18;
    for (const p of PLACES) {
      const [x, y] = toMap(p.x, p.z);
      const d = Math.hypot(px - x, py - y);
      if (d < bestD) {
        bestD = d;
        best = p.slug;
      }
    }
    if (best) {
      setUi({ open: null });
      routeTo(best);
    }
  };

  return (
    <div className={`${glass} pointer-events-auto rounded-xl p-2`}>
      <canvas
        ref={ref}
        style={{ width: w, height: h }}
        onPointerDown={onPick}
        className="block cursor-pointer"
        role="img"
        aria-label="Map of the street. Tap a place to ride there."
      />
      {!compact && <p className="mt-1 text-center font-mono text-[10px] text-[#a9a294]">tap a place to ride there</p>}
    </div>
  );
}

/**
 * Arriving at a place shows a small card by itself: what the project is, one number, and how to
 * open the whole story. E or a tap opens it; riding on puts the card away again.
 */
function Peek({ touch }: { touch: boolean }) {
  const ui = useUi();
  if (!ui.near || ui.open) return null;
  const project = bySlug(ui.near);
  if (!project) return null;
  const accent = accentOf(project.slug);
  const m = media[project.slug];
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-[10.5rem] z-20 flex justify-center px-3 sm:bottom-8 sm:px-4">
      <button
        key={project.slug}
        type="button"
        onClick={() => setUi({ open: project.slug })}
        aria-label={`${project.name}: open the full story`}
        className={`${glass} peek-in pointer-events-auto flex w-full max-w-[33rem] items-stretch gap-3 rounded-2xl p-3 text-left text-[#f3ead7] transition-colors hover:border-white/25 sm:gap-4 sm:p-3.5`}
      >
        {m?.kind === "image" && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={m.src} alt="" className="hidden w-28 shrink-0 rounded-lg border border-white/10 object-cover object-top sm:block" />
        )}
        <span className="min-w-0 flex-1">
          <span className="block font-mono text-[10.5px] uppercase tracking-[0.14em]" style={{ color: accent }}>
            {project.kind} · {project.year}
          </span>
          <span className="mt-0.5 block text-[16px] leading-tight font-semibold">
            {project.name}
            {project.nameBn && (
              <span lang="bn" className="ml-1.5 font-bangla font-normal" style={{ color: accent }}>
                {project.nameBn}
              </span>
            )}
          </span>
          <span className="mt-1 line-clamp-2 text-[13px] leading-snug text-[#cfc8b9]">{project.tagline}</span>
          {project.metric && (
            <span className="mt-1 block truncate text-[12px] text-[#a9a294]">
              <span className="font-mono" style={{ color: accent }}>
                {project.metric.value}
              </span>{" "}
              {project.metric.label}
            </span>
          )}
        </span>
        <span className="self-center rounded-full border border-white/20 px-2.5 py-1 font-mono text-[11px] whitespace-nowrap text-[#ffcf6e]">
          {touch ? "tap" : "E"} · full story
        </span>
      </button>
    </div>
  );
}

/** Where a place's story grows out of on screen: its sign, or the middle of the bottom edge. */
function originOf(slug: string) {
  const place = PLACES.find((p) => p.slug === slug);
  const at = place ? signOf(place) : null;
  const pt = at && view.toScreen ? view.toScreen(at.x, at.y, at.z) : null;
  if (!pt) return { x: window.innerWidth / 2, y: window.innerHeight - 60 };
  return { x: Math.min(Math.max(pt.x, 0), window.innerWidth), y: Math.min(Math.max(pt.y, 0), window.innerHeight) };
}

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * The whole story of a place. It grows out of the shop's sign when opened and shrinks back into it
 * when closed; followed to the project's page, its picture and name carry on into the page's own.
 */
function Panel() {
  const ui = useUi();
  // The story stays on screen while it shrinks away; `shown` is what is drawn.
  const [shown, setShown] = useState<string | null>(ui.open);
  const [prevOpen, setPrevOpen] = useState(ui.open);
  if (ui.open !== prevOpen) {
    setPrevOpen(ui.open);
    if (ui.open) setShown(ui.open);
  }
  const slug = ui.open ?? shown;
  const closing = !ui.open && !!shown;
  const ref = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !slug) return;
    const from = originOf(slug);
    const r = el.getBoundingClientRect();
    const away = `translate(${from.x - (r.left + r.width / 2)}px, ${from.y - (r.top + r.height / 2)}px) scale(0.12)`;
    const still = reducedMotion();
    const anim = closing
      ? el.animate([{ transform: "none", opacity: 1 }, { transform: away, opacity: 0 }], {
          duration: still ? 0 : 280,
          easing: "cubic-bezier(0.5, 0, 0.75, 0)",
          fill: "forwards",
        })
      : el.animate([{ transform: away, opacity: 0 }, { transform: "none", opacity: 1 }], {
          duration: still ? 0 : 460,
          easing: "cubic-bezier(0.2, 0.9, 0.25, 1)",
        });
    if (closing) anim.finished.then(() => setShown(null), () => {});
    return () => anim.cancel();
  }, [slug, closing]);

  const project = slug ? bySlug(slug) : undefined;
  if (!project) return null;
  const m = media[project.slug];
  const accent = accentOf(project.slug);
  const live = project.links.filter((l) => l.label !== "Source");
  const source = project.links.find((l) => l.label === "Source");
  const step = (i: number) => ({ animationDelay: `${120 + i * 45}ms` });
  return (
    <aside
      ref={ref}
      aria-label={project.name}
      inert={closing}
      className={`${glass} pointer-events-auto absolute inset-x-0 bottom-0 z-30 flex max-h-[62vh] origin-center flex-col overflow-hidden rounded-t-2xl text-[#f3ead7] sm:inset-x-auto sm:top-4 sm:right-4 sm:bottom-4 sm:max-h-none sm:w-[26rem] sm:rounded-2xl`}
    >
      <div className="min-h-0 flex-1 overflow-y-auto p-6 pb-4">
        <div className="story-in flex items-start justify-between gap-4" style={step(0)}>
          <p className="font-mono text-[11px] uppercase tracking-[0.16em]" style={{ color: accent }}>
            {project.kind} · {project.year}
          </p>
          <button
            type="button"
            onClick={() => setUi({ open: null })}
            className="-mt-1 -mr-2 inline-flex min-h-10 items-center rounded-full px-3 font-mono text-[12px] text-[#a9a294] hover:text-white"
          >
            ✕ close <span className="ml-1 hidden sm:inline">(E)</span>
          </button>
        </div>
        <ViewTransition name={`title-${project.slug}`} share="morph" default="none">
          <h2 className="story-in mt-2 text-[1.7rem] leading-tight font-semibold tracking-[-0.01em]" style={step(1)}>
            {project.name}
            {project.nameBn && (
              <span lang="bn" className="ml-2 font-bangla text-[1.3rem] font-normal" style={{ color: accent }}>
                {project.nameBn}
              </span>
            )}
          </h2>
        </ViewTransition>
        <p className="story-in mt-2 text-[15px] leading-relaxed text-[#d9d2c3]" style={step(2)}>
          {project.tagline}
        </p>
        {m && (
          <figure className="story-in mt-5" style={step(3)}>
            <ViewTransition name={`hero-${project.slug}`} share="morph" default="none">
              {m.kind === "image" ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={m.src} width={m.width} height={m.height} alt={m.alt} className="w-full rounded-lg border border-white/10" />
              ) : (
                <pre className="overflow-x-auto rounded-lg border border-white/10 bg-black/40 p-3 font-mono text-[11px] leading-[1.65] text-[#e8e2d4]">
                  {m.text}
                </pre>
              )}
            </ViewTransition>
            <figcaption className="mt-1.5 font-mono text-[11px] text-[#8f897c]">{m.caption}</figcaption>
          </figure>
        )}
        {project.metric && (
          <p className="story-in mt-5 text-[14px] leading-relaxed" style={step(4)}>
            <span className="font-mono text-[1.15rem]" style={{ color: accent }}>
              {project.metric.value}
            </span>{" "}
            <span className="text-[#d9d2c3]">{project.metric.label}</span>
          </p>
        )}
        <ul className="story-in mt-4 space-y-2 text-[14px] leading-relaxed text-[#cfc8b9]" style={step(5)}>
          {project.built.slice(0, 2).map((b) => (
            <li key={b} className="grid grid-cols-[1rem_1fr]">
              <span aria-hidden="true" style={{ color: accent }}>
                –
              </span>
              <span>{b}</span>
            </li>
          ))}
        </ul>
      </div>
      {/* The way on, always in view at the bottom however long the story. */}
      <div className="story-in flex flex-wrap gap-x-5 gap-y-1 border-t border-white/10 px-6 py-3 text-[14px]" style={step(6)}>
        <Link href={`/projects/${project.slug}/`} className="inline-flex min-h-10 items-center font-semibold" style={{ color: accent }}>
          The full story →
        </Link>
        {live.map((l) => (
          <a key={l.href} href={l.href} className="inline-flex min-h-10 items-center underline decoration-white/30 underline-offset-4 hover:text-white">
            {l.label} ↗
          </a>
        ))}
        {source && (
          <a href={source.href} className="inline-flex min-h-10 items-center underline decoration-white/30 underline-offset-4 hover:text-white">
            Source ↗
          </a>
        )}
      </div>
    </aside>
  );
}

/**
 * A conversation: speech bubbles over the person talking (at the bottom of the screen on a phone),
 * their line in Bangla with English beneath, and the answers to choose from.
 */
function Talk({ small, touch }: { small: boolean; touch: boolean }) {
  const ui = useUi();
  const d = ui.dialog;
  const box = useRef<HTMLDivElement>(null);
  // On wide screens the bubble follows the speaker's head.
  useEffect(() => {
    if (!d || small) return;
    let frame = 0;
    const follow = () => {
      const el = box.current;
      const pt = view.toScreen?.(d.at.x, d.at.y, d.at.z);
      if (el) {
        // Over the speaker's head, or at the bottom of the screen if they are behind the camera.
        const w = el.offsetWidth;
        const h = el.offsetHeight;
        const x = pt ? Math.min(Math.max(pt.x - w / 2, 12), window.innerWidth - w - 12) : (window.innerWidth - w) / 2;
        const y = pt ? Math.min(Math.max(pt.y - h - 18, 12), window.innerHeight - h - 12) : window.innerHeight - h - 40;
        el.style.transform = `translate(${x}px, ${y}px)`;
        el.style.opacity = "1";
      }
      frame = requestAnimationFrame(follow);
    };
    frame = requestAnimationFrame(follow);
    return () => cancelAnimationFrame(frame);
  }, [d, small]);
  if (!d) return null;
  return (
    <div
      ref={box}
      role="dialog"
      aria-label="Conversation"
      className={
        small
          ? "pointer-events-auto absolute inset-x-3 bottom-[10.5rem] z-40"
          : "pointer-events-auto absolute top-0 left-0 z-40 w-[24rem] opacity-0 transition-opacity duration-200"
      }
    >
      <div className="flex flex-col gap-1.5">
        {d.lines.map((l, i) => (
          <div
            key={`${d.step}-${i}`}
            className={`peek-in max-w-[90%] rounded-2xl px-4 py-2 ${l.who === "you" ? "self-end rounded-br-sm bg-[#ffcf6e] text-[#1b1406]" : `${glass} self-start rounded-bl-sm text-[#f3ead7]`}`}
          >
            <p lang="bn" className="font-bangla text-[16px] leading-snug">
              {l.bn}
            </p>
            <p className={`text-[12px] leading-snug ${l.who === "you" ? "text-[#5c4614]" : "text-[#a9a294]"}`}>{l.en}</p>
          </div>
        ))}
      </div>
      {d.options.length > 0 && (
        <div className="mt-2 flex flex-wrap justify-end gap-2">
          {d.options.map((o, i) => (
            <button
              key={o.id}
              type="button"
              onClick={() => choose(o.id)}
              className={`${glass} inline-flex min-h-10 items-center gap-2 rounded-full px-3.5 py-1.5 text-left text-[#f3ead7] hover:border-[#ffcf6e]/60`}
            >
              {!touch && <span className="font-mono text-[11px] text-[#ffcf6e]">{i + 1}</span>}
              <span lang="bn" className="font-bangla text-[15px]">
                {o.bn}
              </span>
              <span className="text-[12px] text-[#a9a294]">{o.en}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** What people near the rickshaw say out loud: small bubbles over their heads, a few seconds each.
 * Drawn straight into three bubbles every frame, so React does nothing while they move. */
function Overheard() {
  const ui = useUi();
  const boxes = useRef<(HTMLDivElement | null)[]>([]);
  const hidden = !!ui.open || !!ui.dialog;
  useEffect(() => {
    let frame = 0;
    const shown = new Map<number, number>();
    const step = () => {
      const now = performance.now() / 1000;
      for (let i = said.length - 1; i >= 0; i--) if (said[i].until < now) said.splice(i, 1);
      // Bubbles that would cover each other: the newer one goes above.
      const placed: { x: number; y: number; w: number; h: number }[] = [];
      boxes.current.forEach((el, k) => {
        if (!el) return;
        const s = said[k];
        const pt = s && !hidden ? s.at() : null;
        const screen = pt ? view.toScreen?.(pt.x, pt.y, pt.z) : null;
        if (!s || !screen) {
          el.style.opacity = "0";
          return;
        }
        if (shown.get(k) !== s.id) {
          shown.set(k, s.id);
          (el.children[0] as HTMLElement).textContent = s.bn;
          (el.children[1] as HTMLElement).textContent = s.en;
        }
        const w = el.offsetWidth;
        const h = el.offsetHeight;
        const x = Math.min(Math.max(screen.x - w / 2, 8), window.innerWidth - w - 8);
        let y = Math.min(Math.max(screen.y - h - 10, 8), window.innerHeight - h - 8);
        for (const r of placed) if (x < r.x + r.w && r.x < x + w && y < r.y + r.h && r.y < y + h) y = r.y - h - 6;
        placed.push({ x, y, w, h });
        el.style.transform = `translate(${x}px, ${y}px)`;
        // Fading out over its last half second.
        el.style.opacity = String(Math.min(1, (s.until - now) / 0.5));
      });
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [hidden]);
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-30 overflow-hidden">
      {[0, 1, 2].map((k) => (
        <div
          key={k}
          ref={(el) => void (boxes.current[k] = el)}
          className={`${glass} absolute top-0 left-0 max-w-[16rem] rounded-2xl rounded-bl-sm px-3 py-1.5 opacity-0 transition-opacity duration-200`}
        >
          <p lang="bn" className="font-bangla text-[14px] leading-snug text-[#f3ead7]" />
          <p className="text-[11px] leading-snug text-[#a9a294]" />
        </div>
      ))}
    </div>
  );
}

/** Someone close enough to ask for a ride: a button (and the T key). */
function AskButton({ touch }: { touch: boolean }) {
  const ui = useUi();
  if (!ui.ask || ui.dialog || ui.open || (ui.trip && ui.trip.phase !== "waiting")) return null;
  return (
    <div className={`pointer-events-none absolute inset-x-0 z-20 flex justify-center px-4 ${ui.near ? "bottom-[19rem] sm:bottom-[11.5rem]" : "bottom-[10.5rem] sm:bottom-8"}`}>
      <button type="button" onClick={askNearby} className={`${glass} peek-in pointer-events-auto inline-flex items-center gap-2 rounded-full px-4 py-2 text-[#f3ead7]`}>
        {!touch && <span className="rounded border border-white/25 px-1.5 font-mono text-[11px] text-[#ffcf6e]">T</span>}
        <span lang="bn" className="font-bangla text-[15px]">
          যাবেন নাকি?
        </span>
        <span className="text-[13px] text-[#a9a294]">ask {ui.ask} for a ride</span>
      </button>
    </div>
  );
}

/** What the passenger says, and where they are going. */
function TripBanner() {
  const ui = useUi();
  const trip = ui.trip;
  if (ui.paid) {
    return (
      <div className="pointer-events-none absolute inset-x-0 top-[11.5rem] z-30 flex justify-center px-4 sm:top-6" role="status">
        <p className={`${glass} rounded-full px-5 py-2 font-mono text-[15px] font-semibold text-[#ffcf6e]`}>
          +৳{ui.paid} <span className="font-normal text-[#d9d2c3]">· ধন্যবাদ, thank you</span>
        </p>
      </div>
    );
  }
  if (!trip || ui.open || ui.toast || ui.dialog) return null;
  const project = bySlug(trip.to);
  if (!project) return null;
  if (trip.phase === "talking" || trip.phase === "arriving" || trip.phase === "leaving") return null;
  if (trip.phase === "boarding") {
    return (
      <div className="pointer-events-none absolute inset-x-0 top-[11.5rem] z-30 flex justify-center px-4 sm:top-6" role="status">
        <p className={`${glass} rounded-full px-5 py-2 text-[13px] text-[#d9d2c3]`}>
          <span lang="bn" className="font-bangla">
            উঠছেন…
          </span>{" "}
          getting on, hold on a moment
        </p>
      </div>
    );
  }
  return (
    <div className="pointer-events-none absolute inset-x-0 top-[11.5rem] z-30 flex justify-center px-4 sm:top-6" role="status">
      {trip.phase === "waiting" ? (
        <p className={`${glass} max-w-md rounded-full px-5 py-2 text-center text-[13px] text-[#d9d2c3]`}>
          <span className="text-[#ffcf6e]">●</span> Someone is waving for a rickshaw. Stop beside them: they are gold on the map.
        </p>
      ) : (
        <div className={`${glass} max-w-md rounded-2xl px-5 py-3 text-center text-[#f3ead7]`}>
          <p lang="bn" className="font-bangla text-[17px]">
            গন্তব্য: {project.nameBn ?? project.name}
          </p>
          <p className="mt-1 text-[13px] text-[#a9a294]">
            Take them to <span style={{ color: accentOf(project.slug) }}>{project.name}</span>, under the light, and stop there ·{" "}
            <span className="font-mono text-[#ffcf6e]">৳{trip.agreed}</span>
          </p>
        </div>
      )}
    </div>
  );
}

function Toast() {
  const ui = useUi();
  if (!ui.toast) return null;
  return (
    <div className="pointer-events-none absolute inset-x-0 top-[11.5rem] z-40 flex justify-center px-4 sm:top-5" role="status">
      <div className={`${glass} max-w-sm rounded-xl border-[#ffcf6e]/40 px-5 py-3 text-center text-[#f3ead7]`}>
        <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#ffcf6e]">Achievement</p>
        <p className="mt-1 text-[15px] font-semibold">{ui.toast.title}</p>
        <p className="mt-0.5 text-[13px] text-[#d9d2c3]">{ui.toast.text}</p>
      </div>
    </div>
  );
}

/** Touch: a pad to drag for riding, and a bell. */
function TouchControls() {
  const pad = useRef<HTMLDivElement>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const move = (e: React.PointerEvent) => {
    const r = pad.current?.getBoundingClientRect();
    if (!r) return;
    const radius = r.width / 2;
    let dx = (e.clientX - (r.left + radius)) / radius;
    let dy = (e.clientY - (r.top + radius)) / radius;
    const len = Math.hypot(dx, dy);
    if (len > 1) {
      dx /= len;
      dy /= len;
    }
    input.stick.x = dx;
    input.stick.y = -dy;
    setKnob({ x: dx, y: dy });
  };
  const end = () => {
    input.stick.x = 0;
    input.stick.y = 0;
    setKnob({ x: 0, y: 0 });
  };
  return (
    <>
      <div
        ref={pad}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          wakeAudio();
          move(e);
        }}
        onPointerMove={(e) => e.buttons && move(e)}
        onPointerUp={end}
        onPointerCancel={end}
        className={`${glass} pointer-events-auto absolute bottom-6 left-6 z-20 h-32 w-32 touch-none rounded-full`}
        aria-label="Drag to ride"
        role="application"
      >
        <span
          className="absolute top-1/2 left-1/2 h-12 w-12 rounded-full bg-[#ffcf6e]/85"
          style={{ transform: `translate(calc(-50% + ${knob.x * 40}px), calc(-50% + ${knob.y * 40}px))` }}
        />
      </div>
      <button
        type="button"
        onClick={ringBell}
        className={`${glass} pointer-events-auto absolute right-6 bottom-8 z-20 flex h-16 w-16 items-center justify-center rounded-full text-[26px]`}
        aria-label="Ring the bell"
      >
        🔔
      </button>
    </>
  );
}

export default function Hud({
  touch,
  narrow,
  onSite,
}: {
  touch: boolean;
  narrow: boolean;
  onSite: (x: number, y: number) => void;
}) {
  // Phones and narrow windows get the small map up top, out of the way of the place prompt.
  const small = touch || narrow;
  const ui = useUi();
  const [hint, setHint] = useState(true);
  useEffect(() => {
    if (!ui.started) return;
    const t = setTimeout(() => setHint(false), 16000);
    return () => clearTimeout(t);
  }, [ui.started]);
  const pill = `${glass} inline-flex min-h-10 min-w-10 items-center justify-center rounded-full px-3 font-mono text-[12px] text-[#d9d2c3] sm:px-4`;
  return (
    <div
      data-hud
      className={`pointer-events-none absolute inset-0 font-sans transition-opacity duration-700 motion-reduce:transition-none ${
        ui.started ? "opacity-100 delay-[1500ms] motion-reduce:delay-0" : "opacity-0"
      }`}
    >
      {ui.started && (
        <>
          <div className="absolute top-4 left-4 z-20">
            <Counter />
          </div>
          <div className="pointer-events-auto absolute top-4 right-4 z-20 flex flex-col items-end gap-2">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setMuted(ui.sound);
                  setUi({ sound: !ui.sound });
                }}
                className={pill}
                aria-pressed={ui.sound}
                aria-label={ui.sound ? "Sound on" : "Sound off"}
              >
                <span className="sm:hidden">{ui.sound ? "🔊" : "🔇"}</span>
                <span className="hidden sm:inline">sound {ui.sound ? "on" : "off"}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const rain = !ui.rain;
                  setUi({ rain });
                  setRainSound(rain);
                  if (rain) unlock("rain");
                }}
                className={pill}
                aria-pressed={ui.rain}
                aria-label={ui.rain ? "Stop the rain" : "Make it rain"}
              >
                <span className="sm:hidden">{ui.rain ? "🌧" : "☁"}</span>
                <span className="hidden sm:inline">{ui.rain ? "rain on" : "rain"}</span>
              </button>
              <button type="button" onClick={(e) => onSite(e.clientX, e.clientY)} className={pill}>
                site<span className="hidden sm:inline">&nbsp;view</span>
              </button>
            </div>
            {small && <Minimap compact />}
          </div>
          {!small && (
            <div className="absolute right-4 bottom-4 z-20">
              <Minimap compact={false} />
            </div>
          )}
          {!small && hint && !ui.near && (
            <p className="absolute bottom-5 left-5 z-10 max-w-[34rem] font-mono text-[12px] leading-relaxed text-[#a9a294]">
              arrows / W A S D ride · H bell · E open or close a story · T ask someone for a ride
              <br />
              stop beside someone waving to give them a ride
            </p>
          )}
          {touch && !ui.open && <TouchControls />}
          <TripBanner />
          {!ui.dialog && <Peek touch={touch} />}
          <AskButton touch={touch} />
          <Talk small={small} touch={touch} />
          <Overheard />
          <Panel />
          <Toast />
        </>
      )}
    </div>
  );
}
