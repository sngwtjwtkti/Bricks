import { Suspense } from "react";
import { StudType } from "@/components/brand";
import ShopBrowser from "@/components/shop-browser";

export const metadata = { title: "Shop" };

export default function ShopPage() {
  return (
    <div className="mx-auto w-full max-w-5xl px-4 pt-5">
      <StudType as="h1" text="Shop" size={5} color="night" />
      <div className="mt-3">
        <Suspense>
          <ShopBrowser />
        </Suspense>
      </div>
    </div>
  );
}
