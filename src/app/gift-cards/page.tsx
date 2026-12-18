import GiftCardMaker from "@/components/gift-card-maker";

export const metadata = { title: "Gift cards" };

export default function GiftCardsPage() {
  return (
    <div className="mx-auto w-full max-w-4xl px-4 pt-5">
      <h1 className="text-[32px] font-semibold leading-tight text-ink-900">Gift card</h1>
      <p className="mb-6 mt-1 text-[15px] font-semibold text-ink-500">They describe their dream build, or pick a set. You give the bricks.</p>
      <GiftCardMaker />
    </div>
  );
}
