import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-xl px-4 py-24 text-center">
      <div aria-hidden className="mx-auto mb-6 flex w-fit items-end gap-1.5">
        <span className="h-8 w-8 rotate-[-8deg] rounded-lg bg-coral-500 shadow-[inset_0_-4px_0_rgba(0,0,0,0.18)]" />
        <span className="h-12 w-8 rounded-lg bg-sun-400 shadow-[inset_0_-4px_0_rgba(0,0,0,0.18)]" />
        <span className="h-6 w-8 rotate-[10deg] rounded-lg bg-wish-600 shadow-[inset_0_-4px_0_rgba(0,0,0,0.18)]" />
      </div>
      <h1 className="text-3xl font-semibold">We couldn't find that</h1>
      <p className="mt-2 text-ink-600">It may be private, or the link may be wrong.</p>
      <Link href="/" className="btn-brick btn-blue mt-6 px-5 py-2">Design something new</Link>
    </div>
  );
}
