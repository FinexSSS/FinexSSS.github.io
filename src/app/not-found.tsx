import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-[1040px] px-5 pt-20 sm:px-8">
      <p className="font-mono text-[13px] text-faint">404</p>
      <h1 className="mt-3 text-[2rem] font-semibold tracking-[-0.02em]">There is no page at this address.</h1>
      <Link href="/" className="link mt-6 inline-flex min-h-11 items-center font-mono text-[13px]">
        ← index
      </Link>
    </div>
  );
}
