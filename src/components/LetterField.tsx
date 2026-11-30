"use client";

import { useEffect, useRef } from "react";

const LETTERS = "অআইউএওকখগঘচছজঝটঠডঢতথদধনপফবভমযরলশষসহড়য়ৎংঃ";

type Glyph = { x: number; y: number; size: number; speed: number; alpha: number; ch: string };

/** Bangla letters drifting slowly upwards behind the hero. Decorative only. */
export default function LetterField() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const styles = getComputedStyle(document.documentElement);
    const color = styles.getPropertyValue("--accent").trim();
    const family = styles.getPropertyValue("--font-bangla-face").trim() || "sans-serif";
    let glyphs: Glyph[] = [];
    let frame = 0;

    const spawn = (y?: number): Glyph => ({
      x: Math.random() * canvas.clientWidth,
      y: y ?? canvas.clientHeight + 40,
      size: 14 + Math.random() * 30,
      speed: 0.12 + Math.random() * 0.35,
      alpha: 0.05 + Math.random() * 0.13,
      ch: LETTERS[Math.floor(Math.random() * LETTERS.length)],
    });

    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      canvas.width = canvas.clientWidth * dpr;
      canvas.height = canvas.clientHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = Math.round((canvas.clientWidth * canvas.clientHeight) / 14000);
      glyphs = Array.from({ length: count }, () => spawn(Math.random() * canvas.clientHeight));
    };

    const draw = () => {
      ctx.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);
      ctx.fillStyle = color;
      for (const g of glyphs) {
        ctx.globalAlpha = g.alpha;
        ctx.font = `${g.size}px ${family}`;
        ctx.fillText(g.ch, g.x, g.y);
      }
    };

    const tick = () => {
      glyphs = glyphs.map((g) => (g.y < -40 ? spawn() : { ...g, y: g.y - g.speed }));
      draw();
      frame = requestAnimationFrame(tick);
    };

    const onVisibility = () => {
      cancelAnimationFrame(frame);
      if (!document.hidden && !reduced) frame = requestAnimationFrame(tick);
    };

    resize();
    draw();
    if (!reduced) frame = requestAnimationFrame(tick);
    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full" />;
}
