"use client";

import dynamic from "next/dynamic";

/** The 3D street only runs in the browser; while it loads, the page shows a quiet line. */
const Game = dynamic(() => import("./Game"), {
  ssr: false,
  loading: () => (
    <div className="fixed inset-0 flex items-center justify-center bg-[#060a15] font-mono text-[13px] text-[#a9a294]">
      lighting the street…
    </div>
  ),
});

export default function GameLoader() {
  return <Game />;
}
