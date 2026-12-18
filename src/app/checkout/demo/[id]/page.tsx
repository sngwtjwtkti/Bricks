import { notFound, redirect } from "next/navigation";
import DemoPayForm from "@/components/demo-pay-form";
import { getViewer } from "@/lib/auth";
import { canSeeOrder, demoCheckoutAllowed } from "@/lib/orders";
import { money } from "@/lib/pricing";
import { getStore } from "@/lib/store";

export const metadata = { title: "Test checkout" };

export default async function DemoCheckout({ params }: PageProps<"/checkout/demo/[id]">) {
  const { id } = await params;
  if (!demoCheckoutAllowed()) notFound();
  const [order, viewer] = await Promise.all([getStore().getOrder(id), getViewer()]);
  if (!order || !canSeeOrder(order, viewer)) notFound();
  if (order.status !== "pending_payment") redirect(`/orders/${order.id}`);
  return (
    <div className="mx-auto w-full max-w-md space-y-6 px-4 py-12">
      <div className="rounded-2xl bg-amber-50 p-4 text-sm text-amber-900">
        Test checkout. Real payments aren't switched on yet, so nothing is charged and no kit will ship.
      </div>
      <div>
        <h1 className="text-2xl font-bold text-stone-900">{order.title}</h1>
        <p className="text-stone-600">{order.piece_count} pieces · Kit {money(order.kit_cents)}{order.life_cents ? ` + alive ${money(order.life_cents)}` : ""} + shipping {money(order.shipping_cents)} = <b>{money(order.total_cents)}</b></p>
      </div>
      <DemoPayForm orderId={order.id} email={order.email} />
    </div>
  );
}
