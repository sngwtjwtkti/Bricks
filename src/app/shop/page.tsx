import { Suspense } from "react";
import ShopBrowser from "@/components/shop-browser";

export const metadata = { title: "Shop" };

export default function ShopPage() {
  return (
    <div className="mx-auto w-full max-w-5xl px-4 pt-5">
      <h1 className="text-[32px] font-semibold text-ink-900">Shop</h1>
      <div className="mt-3">
        <Suspense>
          <ShopBrowser />
        </Suspense>
      </div>
    </div>
  );
}
