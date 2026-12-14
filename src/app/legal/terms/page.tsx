import { BRAND } from "@/lib/brand";

export const metadata = { title: "Terms" };

export default function Terms() {
  return (
    <article className="prose mx-auto w-full max-w-3xl space-y-4 px-4 py-12 text-stone-700">
      <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">Draft for review by a lawyer before launch.</p>
      <h1 className="text-3xl font-bold text-stone-900">Terms of use</h1>
      <p>{BRAND.name} designs custom brick models from your descriptions and sells them as kits of compatible bricks. {BRAND.disclaimer}</p>
      <h2 className="text-xl font-semibold text-stone-900">Your designs</h2>
      <p>You may use designs you make for personal use. Don't ask for brand names, logos, trademarked characters or anything that copies someone else's product. We may refuse or cancel a design or order that breaks these rules.</p>
      <h2 className="text-xl font-semibold text-stone-900">Orders</h2>
      <p>AI designs can contain mistakes. A person checks every design before it is packed; if we can't make it well, we contact you and refund the order. Kits contain small parts and are not for children under 3. Prices are shown before you pay; tax is added at checkout where it applies.</p>
      <h2 className="text-xl font-semibold text-stone-900">Returns</h2>
      <p>If a kit arrives with missing or damaged parts, write to us within 30 days and we will send the parts or refund you.</p>
      <h2 className="text-xl font-semibold text-stone-900">API</h2>
      <p>Keep your API keys secret. You are responsible for what is done with them. We may limit or switch off keys that are abused.</p>
      <p>Questions: {BRAND.supportEmail}</p>
    </article>
  );
}
