import type { Metadata } from "next";
import "./globals.css";
import Analytics from "@/components/analytics";
import Footer from "@/components/footer";
import BagSheet from "@/components/bag-sheet";
import { BottomBar, FooterGate, SiteHeader, Toast } from "@/components/site-chrome";
import { BRAND, SITE_URL } from "@/lib/brand";
import { getViewer } from "@/lib/auth";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: `${BRAND.name}: describe any brick model, get the kit`, template: `%s · ${BRAND.name}` },
  description: "Describe a model in your own words. We design it from real bricks, show it in 3D with instructions, and ship you the kit.",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const viewer = await getViewer();
  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full flex-col font-sans">
        <SiteHeader signedIn={!!viewer.userId} isAdmin={viewer.isAdmin} />
        <main className="flex flex-1 flex-col">{children}</main>
        <FooterGate>
          <Footer />
        </FooterGate>
        <BottomBar signedIn={!!viewer.userId} />
        <Toast />
        <BagSheet />
        <Analytics userId={viewer.userId} />
      </body>
    </html>
  );
}
