import BagView from "@/components/bag-view";

export const metadata = { title: "Bag" };

export default function BagPage() {
  return (
    <div className="mx-auto w-full max-w-2xl px-4 pt-5">
      <h1 className="mb-4 text-[30px] font-semibold text-ink-900">Bag</h1>
      <BagView />
    </div>
  );
}
