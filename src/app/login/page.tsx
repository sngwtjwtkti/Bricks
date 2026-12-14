import { redirect } from "next/navigation";
import LoginForm from "@/components/login-form";
import { authMode, getViewer } from "@/lib/auth";

export const metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const viewer = await getViewer();
  const sp = await searchParams;
  const next = typeof sp.next === "string" && sp.next.startsWith("/") ? sp.next : "/account";
  if (viewer.userId) redirect(next);
  return (
    <div className="mx-auto w-full max-w-md px-4 py-16">
      <h1 className="text-3xl font-bold text-stone-900">Sign in</h1>
      <p className="mt-2 text-stone-600">Keep your designs, follow your orders and get API keys. Designs you made as a guest move to your account.</p>
      <div className="mt-8">
        <LoginForm mode={authMode()} next={next} error={typeof sp.error === "string" ? sp.error : null} />
      </div>
    </div>
  );
}
