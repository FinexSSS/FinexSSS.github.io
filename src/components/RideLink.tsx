"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { RIDE_EVENT } from "@/components/RideChoice";

/** "Ride" in the header: starts the ride in place on the home page, or goes there with ?ride. */
export default function RideLink({ className }: { className: string }) {
  const path = usePathname();
  return (
    <Link
      href="/?ride"
      className={className}
      onClick={(e) => {
        if (path !== "/") return;
        e.preventDefault();
        window.dispatchEvent(new Event(RIDE_EVENT));
      }}
    >
      Ride
    </Link>
  );
}
