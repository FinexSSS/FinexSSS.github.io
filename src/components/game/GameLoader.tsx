"use client";

import dynamic from "next/dynamic";

/** Start fetching the street's code early, for example when a visitor hovers over "Ride". */
export const preloadGame = () => void import("./Game");

/** The 3D street only runs in the browser. Until it is ready the page shows its photo, so no loader here. */
const Game = dynamic(() => import("./Game"), { ssr: false, loading: () => null });

export default function GameLoader(props: { onReady: () => void; onSite: (x: number, y: number) => void }) {
  return <Game {...props} />;
}
