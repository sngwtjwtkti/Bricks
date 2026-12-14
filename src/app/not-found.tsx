import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-xl px-4 py-24 text-center">
      <h1 className="text-3xl font-bold">We couldn't find that</h1>
      <p className="mt-2 text-stone-600">It may be private, or the link may be wrong.</p>
      <Link href="/" className="mt-6 inline-block rounded-full bg-orange-600 px-5 py-2 font-semibold text-white">Design something new</Link>
    </div>
  );
}
