import { notFound, redirect } from "next/navigation";
import DemoPayForm from "@/components/demo-pay-form";
import { getViewer } from "@/lib/auth";
import { canSeeOrder, demoCheckoutAllowed } from "@/lib/orders";
import { money } from "@/lib/pricing";
import { getStore, type OrderRow } from "@/lib/store";

export const metadata = { title: "Test checkout" };

export default async function DemoCheckout({ params, searchParams }: PageProps<"/checkout/demo/[id]">) {
  const { id } = await params;
  const bag = (await searchParams).bag;
  if (!demoCheckoutAllowed()) notFound();
  const [order, viewer] = await Promise.all([getStore().getOrder(id), getViewer()]);
  if (!order || !canSeeOrder(order, viewer)) notFound();
  if (order.status !== "pending_payment") redirect(`/orders/${order.id}`);
  // a whole bag: the first order carries shipping, the rest are listed after it
  const ids = typeof bag === "string" ? bag.split(",").filter((x) => x && x !== order.id).slice(0, 12) : [];
  const rest = (await Promise.all(ids.map((x) => getStore().getOrder(x)))).filter((o): o is OrderRow => !!o && canSeeOrder(o, viewer) && o.status === "pending_payment");
  const all = [order, ...rest];
  const total = all.reduce((n, o) => n + o.total_cents, 0);
  return (
    <div className="mx-auto w-full max-w-md space-y-6 px-4 py-12">
      <div className="rounded-2xl bg-sun-50 p-4 text-sm text-ink-900">
        Test checkout. Real payments aren't switched on yet, so nothing is charged and no kit will ship.
      </div>
      {all.length === 1 ? (
        <div>
          <h1 className="text-2xl font-semibold text-ink-900">{order.title}</h1>
          <p className="text-ink-600">{order.title.endsWith("custom figure") ? "Custom figure" : `${order.piece_count} pieces · Kit`} {money(order.kit_cents)}{order.life_cents ? ` + alive ${money(order.life_cents)}` : ""} + shipping {money(order.shipping_cents)} = <b>{money(order.total_cents)}</b></p>
        </div>
      ) : (
        <div>
          <h1 className="text-2xl font-semibold text-ink-900">Your bag</h1>
          <ul className="mt-2 divide-y divide-ink-100 rounded-2xl bg-white ring-2 ring-ink-100">
            {all.map((o) => (
              <li key={o.id} className="flex justify-between px-4 py-2 text-sm"><span className="truncate pr-3">{o.title}</span><span className="font-bold">{money(o.kit_cents + (o.life_cents ?? 0))}</span></li>
            ))}
            <li className="flex justify-between px-4 py-2 text-sm"><span>Shipping</span><span className="font-bold">{money(order.shipping_cents)}</span></li>
            <li className="flex justify-between px-4 py-2"><span className="font-bold">Total</span><span className="font-bold">{money(total)}</span></li>
          </ul>
        </div>
      )}
      <DemoPayForm orderId={order.id} moreOrderIds={rest.map((o) => o.id)} email={order.email} />
    </div>
  );
}
