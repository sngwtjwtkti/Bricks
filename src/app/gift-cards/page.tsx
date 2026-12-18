import { StudType } from "@/components/brand";
import GiftCardMaker from "@/components/gift-card-maker";

export const metadata = { title: "Gift cards" };

export default function GiftCardsPage() {
  return (
    <div className="mx-auto w-full max-w-4xl px-4 pt-5">
      <StudType as="h1" text="Gift card" size={5} color="night" />
      <p className="mb-6 mt-3 text-[16px] font-semibold text-ink-600">They describe their dream build, or pick a set. You give the bricks.</p>
      <GiftCardMaker />
    </div>
  );
}
