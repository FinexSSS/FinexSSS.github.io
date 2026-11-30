"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { chime, fanfare, setMuted, sparkle, wakeAudio } from "./audio";
import Hud, { ringBell } from "./Hud";
import Scene, { type SceneEvents } from "./Scene";
import { getUi, input, photo, rider, setOnUnlock, setUi } from "./state";
import { prepareFonts } from "./textures";

function webglWorks() {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") ?? c.getContext("webgl"));
  } catch {
    return false;
  }
}

function measureLayout() {
  return { wide: window.innerWidth >= 760, touch: window.matchMedia("(pointer: coarse)").matches };
}

const RIDE_KEYS = new Set(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "KeyW", "KeyA", "KeyS", "KeyD", "Space"]);

export default function Game() {
  // This component only ever renders in the browser (see GameLoader), so it can look at window.
  const [status, setStatus] = useState<"loading" | "ready" | "nogl">(() => (webglWorks() ? "loading" : "nogl"));
  const [layout, setLayout] = useState(measureLayout);

  useEffect(() => {
    const onResize = () => setLayout(measureLayout());
    window.addEventListener("resize", onResize);
    if (status === "loading") void prepareFonts().then(() => setStatus("ready"));
    return () => window.removeEventListener("resize", onResize);
  }, [status]);

  useEffect(() => {
    // Development aid: ?photo exposes the camera and rider to scripts taking screenshots.
    if (new URLSearchParams(window.location.search).has("photo")) Object.assign(window, { __photo: { photo, rider } });
  }, []);

  useEffect(() => {
    setOnUnlock(() => fanfare());
    const down = (e: KeyboardEvent) => {
      const ui = getUi();
      if (!ui.started) return;
      if (RIDE_KEYS.has(e.code)) {
        e.preventDefault();
        input.keys.add(e.code);
      }
      if (e.code === "KeyH") ringBell();
      if ((e.code === "KeyE" || e.code === "Enter") && ui.near && !ui.open) setUi({ open: ui.near });
      if (e.code === "Escape" && ui.open) setUi({ open: null });
    };
    const up = (e: KeyboardEvent) => input.keys.delete(e.code);
    const blur = () => input.keys.clear();
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, []);

  const events: SceneEvents = useMemo(() => ({ found: () => chime(), firefly: () => sparkle() }), []);

  const start = () => {
    wakeAudio();
    setMuted(!getUi().sound);
    setUi({ started: true });
  };

  if (status === "nogl") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#060a15] p-6 text-[#f3ead7]">
        <div className="max-w-md">
          <h1 className="text-[2rem] font-semibold">Shahariar Akram</h1>
          <p className="mt-3 text-[#d9d2c3]">
            This page is a small 3D street to ride through, but your browser cannot show 3D graphics here.
          </p>
          <Link href="/work/" className="mt-6 inline-flex min-h-12 items-center rounded-full bg-[#ffcf6e] px-6 font-semibold text-[#1a1306]">
            See the projects as a list
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 overflow-hidden bg-[#060a15]">
      {status === "ready" ? (
        <Scene events={events} wide={layout.wide} />
      ) : (
        <p className="absolute inset-0 flex items-center justify-center font-mono text-[13px] text-[#a9a294]">
          lighting the street…
        </p>
      )}
      <Hud touch={layout.touch} narrow={!layout.wide} onStart={start} />
    </div>
  );
}
