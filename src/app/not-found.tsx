import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-3xl px-6 py-32 text-center">
      <p lang="bn" className="font-bangla text-6xl text-accent">
        হারিয়ে গেছেন?
      </p>
      <h1 className="mt-6 font-display text-3xl font-semibold">This page doesn&apos;t exist.</h1>
      <Link href="/" className="mt-8 inline-block text-accent underline underline-offset-4">
        Back to the homepage
      </Link>
    </div>
  );
}
