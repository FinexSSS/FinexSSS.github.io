"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { audioState, chime, coins, fanfare, pauseAudio, setCitySound, setMuted, setRainSound, sparkle, stopAll, wakeAudio } from "./audio";
import Hud, { ringBell } from "./Hud";
import { askNearby, choose } from "./Passenger";
import { PEOPLE_BODIES } from "./People";
import { preloadFirstModels } from "./Models";
import { guessTier, startTier } from "./quality";
import Scene, { routeTo, type SceneEvents } from "./Scene";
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

/** Start the ride: audio was woken by the click that chose riding; the camera's opening move begins now. */
function begin() {
  wakeAudio();
  setMuted(!getUi().sound);
  setCitySound(true);
  setRainSound(getUi().rain);
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  rider.startedAt = performance.now() / 1000 - (reduce ? 10 : 0);
  setUi({ started: true });
}

/**
 * The street. Only ever rendered in the browser (see GameLoader). `onReady` fires when the first
 * frame can be shown, so the page can fade from the photo to the live street; `onSite` asks the
 * page to go to the site view.
 */
export default function Game({ onReady, onSite }: { onReady: () => void; onSite: (x: number, y: number) => void }) {
  const [status, setStatus] = useState<"loading" | "ready" | "nogl">(() => {
    if (!webglWorks()) return "nogl";
    startTier(guessTier());
    preloadFirstModels();
    return "loading";
  });
  // Start once the first models are in, or after a while anyway on a slow connection.
  const started = useRef(false);
  const go = useCallback(() => {
    if (started.current) return;
    started.current = true;
    // Two frames for the first picture to land.
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        begin();
        onReady();
      }),
    );
  }, [onReady]);
  const [layout, setLayout] = useState(measureLayout);

  useEffect(() => {
    const onResize = () => setLayout(measureLayout());
    window.addEventListener("resize", onResize);
    if (status === "loading") {
      void prepareFonts().then(() => setStatus("ready"));
    }
    const slow = status === "ready" ? setTimeout(go, 9000) : undefined;
    return () => {
      window.removeEventListener("resize", onResize);
      clearTimeout(slow);
    };
  }, [status, go]);

  useEffect(() => {
    // Development aid: ?photo exposes the camera and rider to scripts taking screenshots.
    if (new URLSearchParams(window.location.search).has("photo")) Object.assign(window, { __photo: { photo, rider, getUi, setUi, audioState, people: PEOPLE_BODIES, routeTo } });
    // Sound belongs to the street: a hidden tab pauses it, leaving the street stops it.
    const onVisibility = () => pauseAudio(document.hidden);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      stopAll();
      setUi({ started: false, open: null, near: null });
    };
  }, []);

  useEffect(() => {
    setOnUnlock(() => fanfare());
    const down = (e: KeyboardEvent) => {
      const ui = getUi();
      if (!ui.started) return;
      // Opened straight from a link, audio may still be waiting for a first key press.
      wakeAudio();
      if (RIDE_KEYS.has(e.code)) {
        e.preventDefault();
        input.keys.add(e.code);
      }
      if (e.code === "KeyH") ringBell();
      // In a conversation: 1 to 3 answer, Esc says no.
      if (ui.dialog) {
        const i = ["Digit1", "Digit2", "Digit3", "Digit4", "Numpad1", "Numpad2", "Numpad3", "Numpad4"].indexOf(e.code) % 4;
        const option = ui.dialog.options[i];
        if (i >= 0 && option && !e.repeat) choose(option.id);
        if (e.code === "Escape") choose("no");
        return;
      }
      if (e.code === "KeyT" && !e.repeat) askNearby();
      // E opens the story of the place you are at, and closes it again.
      if (e.code === "KeyE" && e.repeat) return;
      if (e.code === "KeyE" && ui.open) setUi({ open: null });
      else if ((e.code === "KeyE" || e.code === "Enter") && ui.near && !ui.open) setUi({ open: ui.near });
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

  const events: SceneEvents = useMemo(
    () => ({ found: () => chime(), firefly: () => sparkle(), board: () => chime(), paid: () => coins() }),
    [],
  );

  if (status === "nogl") {
    return (
      <div className="fixed inset-0 z-10 flex items-center justify-center bg-[#060a15] p-6 text-[#f3ead7]">
        <div className="max-w-md">
          <p className="font-display text-[2rem] font-semibold">The street needs 3D graphics</p>
          <p className="mt-3 text-[#d9d2c3]">This browser cannot show them here, but every project is on the site.</p>
          <button
            type="button"
            onClick={(e) => onSite(e.clientX, e.clientY)}
            className="mt-6 inline-flex min-h-12 items-center rounded-full bg-[#ffcf6e] px-6 font-semibold text-[#1a1306]"
          >
            Go to the site
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 overflow-hidden bg-[#060a15]">
      {status === "ready" && <Scene events={events} wide={layout.wide} onLoaded={go} />}
      <Hud touch={layout.touch} narrow={!layout.wide} onSite={onSite} />
    </div>
  );
}
