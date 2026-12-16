import { BRAND } from "@/lib/brand";

export const metadata = { title: "Privacy" };

export default function Privacy() {
  return (
    <article className="mx-auto w-full max-w-3xl space-y-4 px-4 py-12 text-ink-700">
      <p className="rounded-xl bg-sun-50 p-3 text-sm text-ink-900">Draft for review by a lawyer before launch.</p>
      <h1 className="text-3xl font-semibold text-ink-900">Privacy</h1>
      <p>We keep what we need to make and ship your kit: your email, your designs and prompts, and for orders your shipping address. Payments are handled by Stripe; we never see your card.</p>
      <p>We share your order and address with the company that packs and ships your kit, and nobody else except where the law requires. Your prompts are sent to our AI provider to make the design. We use privacy-friendly analytics to see which pages are used.</p>
      <p>Photos for &quot;Your figure&quot; never leave your device: the page reads them inside your browser with a model that runs on your device (its files are downloaded from Google's public model store, but your photo is not sent anywhere) and does not upload or save them. Only the figure you build (its colours, hair, face, print and name) is saved, and it goes to the print shop that makes it when you order.</p>
      <p>Designs are private unless you choose to share them. You can ask us to delete your account and data at {BRAND.supportEmail}.</p>
    </article>
  );
}
