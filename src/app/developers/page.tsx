import Link from "next/link";
import { BRAND, SITE_URL } from "@/lib/brand";
import { TOOLS } from "@/lib/mcp";

export const metadata = { title: "API and MCP" };

const Code = ({ children }: { children: string }) => <pre className="overflow-x-auto rounded-2xl bg-stone-900 p-4 text-sm text-stone-100"><code>{children}</code></pre>;

export default function Developers() {
  const api = `${SITE_URL}/api/v1`;
  return (
    <div className="mx-auto w-full max-w-3xl space-y-10 px-4 py-12">
      <div>
        <h1 className="text-3xl font-bold text-stone-900">Build with {BRAND.name}</h1>
        <p className="mt-2 text-stone-600">Design brick models, read parts lists, download booklets and start kit orders from your own app, or let an AI assistant do it through MCP. Make an API key on <Link href="/account" className="text-orange-700 underline">your account page</Link>.</p>
      </div>
      <section className="space-y-3">
        <h2 className="text-xl font-bold text-stone-900">MCP server</h2>
        <p className="text-stone-600">Add this remote MCP server to Claude or any MCP client, with your key as a bearer token.</p>
        <Code>{`URL:    ${SITE_URL}/api/mcp\nHeader: Authorization: Bearer wb_your_key`}</Code>
        <ul className="list-disc space-y-1 pl-5 text-sm text-stone-700">
          {TOOLS.map((t) => <li key={t.name}><code className="font-semibold">{t.name}</code>: {t.description}</li>)}
        </ul>
      </section>
      <section className="space-y-3">
        <h2 className="text-xl font-bold text-stone-900">REST API</h2>
        <p className="text-stone-600">Full spec: <a href="/api/v1/openapi.json" className="text-orange-700 underline">openapi.json</a>. A design takes 10 to 60 seconds, so start it and poll.</p>
        <Code>{`curl -X POST ${api}/designs \\
  -H "Authorization: Bearer wb_your_key" -H "content-type: application/json" \\
  -d '{"prompt":"a small yellow submarine","tier":"small"}'

curl ${api}/designs/DESIGN_ID -H "Authorization: Bearer wb_your_key"
curl ${api}/designs/DESIGN_ID/parts -H "Authorization: Bearer wb_your_key"
curl -o booklet.pdf ${api}/designs/DESIGN_ID/files/pdf -H "Authorization: Bearer wb_your_key"

curl -X POST ${api}/orders -H "Authorization: Bearer wb_your_key" -H "content-type: application/json" \\
  -d '{"designId":"DESIGN_ID","country":"US"}'`}</Code>
        <p className="text-sm text-stone-600">Orders return a <code>checkoutUrl</code>. The API never charges anyone: a person opens the link and pays. Every kit is checked by our staff before it ships. Limits: the same daily design limit as the website, and up to 15 changes per design.</p>
      </section>
    </div>
  );
}
