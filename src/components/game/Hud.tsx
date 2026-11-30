"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { bySlug, media } from "@/content/projects";

import { bell, setMuted, wakeAudio } from "./audio";
import { accentOf } from "./Places";
import { routeTo } from "./Scene";
import { input, rider, setUi, unlock, useUi } from "./state";
import { BOUNDS, FIREFLIES, PLACES, POND, RING } from "./world";

const glass = "border border-white/10 bg-[#0b1020]/80 backdrop-blur-md shadow-[0_8px_40px_rgba(0,0,0,0.45)]";

export function ringBell() {
  wakeAudio();
  bell();
  rider.bellAt = performance.now() / 1000;
  unlock("bell");
}

function Intro({ onStart }: { onStart: () => void }) {
  const ui = useUi();
  return (
    <div className="pointer-events-auto absolute inset-0 z-30 flex items-center justify-center bg-gradient-to-b from-[#060a15]/40 via-[#060a15]/55 to-[#060a15]/85 p-5">
      <div className={`${glass} w-full max-w-[34rem] rounded-2xl p-7 text-[#f3ead7] sm:p-9`}>
        <p className="font-mono text-[12px] uppercase tracking-[0.18em] text-[#ffcf6e]">Dhaka, after dark</p>
        <h1 className="mt-3 text-[2.2rem] leading-tight font-semibold tracking-[-0.02em] sm:text-[2.8rem]">Shahariar Akram</h1>
        <p className="mt-4 text-[1.05rem] leading-relaxed text-[#d9d2c3]">
          Every lit shop on this street is something I built. Ride the rickshaw up to one and its story opens.
        </p>
        <p className="mt-4 font-mono text-[12px] leading-relaxed text-[#a9a294]">
          <span className="hidden sm:inline">Arrow keys or W A S D to ride · H rings the bell · tap the map to ride somewhere</span>
          <span className="sm:hidden">Drag the pad at the bottom left to ride · tap the map to ride somewhere</span>
        </p>
        {ui.found.length > 0 && (
          <p className="mt-3 font-mono text-[12px] text-[#ffcf6e]">
            Welcome back: {ui.found.length} of {PLACES.length} found.
          </p>
        )}
        <div className="mt-7 flex flex-wrap items-center gap-4">
          <button
            type="button"
            onClick={onStart}
            autoFocus
            className="min-h-12 rounded-full bg-[#ffcf6e] px-7 text-[15px] font-semibold text-[#1a1306] transition hover:bg-[#ffe0a0] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#ffcf6e]"
          >
            Start riding
          </button>
          <Link href="/work/" className="inline-flex min-h-12 items-center text-[14px] text-[#d9d2c3] underline decoration-white/30 underline-offset-4 hover:text-white">
            Show me the list instead
          </Link>
        </div>
        <p className="mt-5 font-mono text-[11px] text-[#8f897c]">
          3D models by Sketchfab artists,{" "}
          <Link href="/work/#credits" className="underline decoration-white/25 underline-offset-2 hover:text-[#d9d2c3]">
            credited here
          </Link>
          .
        </p>
      </div>
    </div>
  );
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
    const draw = () => {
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

function Prompt() {
  const ui = useUi();
  if (!ui.near || ui.open) return null;
  const place = PLACES.find((p) => p.slug === ui.near);
  const project = bySlug(ui.near);
  if (!place || !project) return null;
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-28 z-20 flex justify-center px-4 sm:bottom-10">
      <button
        type="button"
        onClick={() => setUi({ open: place.slug })}
        className={`${glass} pointer-events-auto flex items-center gap-3 rounded-full px-5 py-3 text-left text-[#f3ead7]`}
      >
        <span className="h-2.5 w-2.5 rounded-full" style={{ background: accentOf(place.slug) }} />
        <span className="text-[14px]">
          <span className="font-semibold">{project.name}</span>
          <span className="text-[#a9a294]"> · {project.tagline.split(":")[0].split(".")[0]}</span>
        </span>
        <span className="ml-2 rounded-full border border-white/20 px-2.5 py-0.5 font-mono text-[11px] text-[#ffcf6e]">
          <span className="hidden sm:inline">E · </span>look
        </span>
      </button>
    </div>
  );
}

function Panel() {
  const ui = useUi();
  const project = ui.open ? bySlug(ui.open) : undefined;
  if (!project) return null;
  const m = media[project.slug];
  const accent = accentOf(project.slug);
  const live = project.links.filter((l) => l.label !== "Source");
  const source = project.links.find((l) => l.label === "Source");
  return (
    <aside
      aria-label={project.name}
      className={`${glass} pointer-events-auto absolute inset-x-0 bottom-0 z-30 max-h-[78vh] overflow-y-auto rounded-t-2xl p-6 text-[#f3ead7] sm:inset-x-auto sm:top-4 sm:right-4 sm:bottom-4 sm:max-h-none sm:w-[26rem] sm:rounded-2xl`}
    >
      <div className="flex items-start justify-between gap-4">
        <p className="font-mono text-[11px] uppercase tracking-[0.16em]" style={{ color: accent }}>
          {project.kind} · {project.year}
        </p>
        <button
          type="button"
          onClick={() => setUi({ open: null })}
          className="-mt-1 -mr-2 inline-flex min-h-10 items-center rounded-full px-3 font-mono text-[12px] text-[#a9a294] hover:text-white"
        >
          keep riding <span className="ml-1 hidden sm:inline">(esc)</span>
        </button>
      </div>
      <h2 className="mt-2 text-[1.7rem] leading-tight font-semibold tracking-[-0.01em]">
        {project.name}
        {project.nameBn && (
          <span lang="bn" className="ml-2 font-bangla text-[1.3rem] font-normal" style={{ color: accent }}>
            {project.nameBn}
          </span>
        )}
      </h2>
      <p className="mt-2 text-[15px] leading-relaxed text-[#d9d2c3]">{project.tagline}</p>
      {m && (
        <figure className="mt-5">
          {m.kind === "image" ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={m.src} width={m.width} height={m.height} alt={m.alt} className="w-full rounded-lg border border-white/10" />
          ) : (
            <pre className="overflow-x-auto rounded-lg border border-white/10 bg-black/40 p-3 font-mono text-[11px] leading-[1.65] text-[#e8e2d4]">
              {m.text}
            </pre>
          )}
          <figcaption className="mt-1.5 font-mono text-[11px] text-[#8f897c]">{m.caption}</figcaption>
        </figure>
      )}
      {project.metric && (
        <p className="mt-5 text-[14px] leading-relaxed">
          <span className="font-mono text-[1.15rem]" style={{ color: accent }}>
            {project.metric.value}
          </span>{" "}
          <span className="text-[#d9d2c3]">{project.metric.label}</span>
        </p>
      )}
      <ul className="mt-4 space-y-2 text-[14px] leading-relaxed text-[#cfc8b9]">
        {project.built.slice(0, 2).map((b) => (
          <li key={b} className="grid grid-cols-[1rem_1fr]">
            <span aria-hidden="true" style={{ color: accent }}>
              –
            </span>
            <span>{b}</span>
          </li>
        ))}
      </ul>
      <div className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-[14px]">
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

function Toast() {
  const ui = useUi();
  if (!ui.toast) return null;
  return (
    <div className="pointer-events-none absolute inset-x-0 top-24 z-40 flex justify-center px-4 sm:top-5" role="status">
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

export default function Hud({ touch, narrow, onStart }: { touch: boolean; narrow: boolean; onStart: () => void }) {
  // Phones and narrow windows get the small map up top, out of the way of the place prompt.
  const small = touch || narrow;
  const ui = useUi();
  const [hint, setHint] = useState(true);
  useEffect(() => {
    if (!ui.started) return;
    const t = setTimeout(() => setHint(false), 14000);
    return () => clearTimeout(t);
  }, [ui.started]);
  return (
    <div className="pointer-events-none absolute inset-0 font-sans">
      {!ui.started && <Intro onStart={onStart} />}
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
                className={`${glass} min-h-10 min-w-10 rounded-full px-3 font-mono text-[12px] text-[#d9d2c3] sm:px-4`}
                aria-pressed={ui.sound}
                aria-label={ui.sound ? "Sound on" : "Sound off"}
              >
                <span className="sm:hidden">{ui.sound ? "🔊" : "🔇"}</span>
                <span className="hidden sm:inline">sound {ui.sound ? "on" : "off"}</span>
              </button>
              <Link href="/work/" className={`${glass} inline-flex min-h-10 items-center rounded-full px-3 font-mono text-[12px] text-[#d9d2c3] sm:px-4`}>
                list<span className="hidden sm:inline">&nbsp;view</span>
              </Link>
            </div>
            {small && <Minimap compact />}
          </div>
          {!small && (
            <div className="absolute right-4 bottom-4 z-20">
              <Minimap compact={false} />
            </div>
          )}
          {!small && hint && (
            <p className="absolute bottom-5 left-5 z-10 font-mono text-[12px] text-[#a9a294]">
              arrows / W A S D ride · H bell · E look · Esc close
            </p>
          )}
          {touch && !ui.open && <TouchControls />}
          <Prompt />
          <Panel />
          <Toast />
        </>
      )}
    </div>
  );
}
