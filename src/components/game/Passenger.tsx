"use client";

/**
 * Passengers. Someone waits on the footpath, waving; stop beside them and they climb on and ask
 * for a project ("ভাই, যাবেন?"). Ride them there for the fare. They prefer places not found yet,
 * so carrying passengers is also a way round the whole portfolio.
 */

import { useFrame } from "@react-three/fiber";
import { useRef } from "react";

import { roadside } from "./solids";
import { deliver, getUi, rider, setUi } from "./state";
import { PLACES, RING } from "./world";

/** Footpath spots where people wait, away from the shops' doors. */
const SPOTS = roadside(22, RING.width / 2 + 2.6).filter((s) =>
  PLACES.every((p) => Math.hypot(s.x - p.anchor.x, s.z - p.anchor.z) > p.anchor.r + 4),
);

export type TripEvents = { board: () => void; paid: () => void };

/** Decides when a passenger appears, when they board and when they arrive. */
export function TripDirector({ events }: { events: TripEvents }) {
  const nextAt = useRef(9);
  useFrame(({ clock }) => {
    const ui = getUi();
    if (!ui.started) return;
    const t = clock.elapsedTime;
    const trip = ui.trip;
    if (!trip) {
      if (t < nextAt.current) return;
      const unfound = PLACES.filter((p) => !ui.found.includes(p.slug));
      const pool = unfound.length ? unfound : PLACES;
      const to = pool[Math.floor(Math.random() * pool.length)];
      const far = (s: { x: number; z: number }, x: number, z: number) => Math.hypot(s.x - x, s.z - z);
      const near = SPOTS.filter((s) => {
        const d = far(s, rider.x, rider.z);
        return d > 25 && d < 120 && far(s, to.anchor.x, to.anchor.z) > 40;
      });
      const list = near.length ? near : SPOTS;
      const at = list[Math.floor(Math.random() * list.length)];
      const fare = Math.max(40, Math.round((30 + far(at, to.anchor.x, to.anchor.z) * 0.4) / 10) * 10);
      setUi({ trip: { phase: "waiting", at, to: to.slug, fare } });
      return;
    }
    if (trip.phase === "waiting") {
      if (Math.hypot(rider.x - trip.at.x, rider.z - trip.at.z) < 4.5 && Math.abs(rider.speed) < 2.5) {
        setUi({ trip: { ...trip, phase: "riding" } });
        events.board();
      }
    } else if (ui.near === trip.to) {
      deliver(trip.fare);
      events.paid();
      nextAt.current = t + 8;
    }
  });
  return null;
}
