import { StudType } from "@/components/brand";
import BagView from "@/components/bag-view";

export const metadata = { title: "Bag" };

export default function BagPage() {
  return (
    <div className="mx-auto w-full max-w-2xl px-4 pt-5">
      <StudType as="h1" text="Bag" size={5} color="night" className="mb-5 block" />
      <BagView />
    </div>
  );
}
