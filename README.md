# Wishbrick

Describe any brick model, an AI designs it, you see it in 3D with a parts list and a step-by-step booklet, pay, and a supplier packs and ships the kit.

"Wishbrick" is a working name. Change it with `NEXT_PUBLIC_BRAND_NAME`. The product never uses the LEGO name; the footer says the bricks are compatible and not affiliated.

## What's in here

| Area | Where |
| --- | --- |
| Landing, studio (3D viewer, steps, parts, changes, files), account, order tracking | `src/app`, `src/components` |
| Design engine: blueprint → bricks, slopes, curves → stability check → steps | `src/lib/engine` |
| AI designer (Claude, with a repair round and a cost cap) and free template fallback | `src/lib/engine/planner.ts` |
| Exports: booklet PDF, LDraw, parts CSV, BrickLink XML, SVG | `src/lib/files.ts` |
| Design jobs (run after the request; a page poll or the daily cron re-runs any left queued) | `src/lib/designs.ts`, `/api/cron/jobs` |
| Checkout (Stripe, test mode first), staff review, supplier hand-off | `src/lib/orders.ts`, `/admin` |
| Suppliers: sandbox, BuyMeBricks (needs partner approval), manual | `src/lib/suppliers` |
| Emails (Resend), analytics (PostHog) | `src/lib/email.ts`, `src/components/analytics.tsx` |
| Public REST API and MCP server | `/api/v1/*`, `/api/mcp`, docs at `/developers` |
| Database schema with RLS | `supabase/migrations` |

## Run it

```bash
npm install
npm run dev
```

With no environment variables it runs in **demo mode**: data lives in memory (saved to `.data/` in dev), sign-in needs only an email, designs come from the free templates and checkout is a no-charge test. Copy `.env.example` to `.env.local` to switch on the real services one at a time.

Checks:

```bash
npm run typecheck
npm run lint
npm run build
npm run smoke   # API key, MCP tools, design, quote, order and the full staff flow, all free
```

## Every order is checked by a person

Paid orders land in `/admin` as "Needs review". Staff look at the model and the stability check, approve it, then send it to a supplier. Nothing reaches a supplier without that step.

## Costs

The AI designer is off until `ANTHROPIC_API_KEY` is set. Standard designs use Claude Haiku (about $0.01 or less each); premium uses Claude Opus. Each design and its edits stop at `DESIGN_COST_CAP_USD` (default $1.50).

The designer plans whole play scenes (buildings, towers, walls, ships, islands, minifigure armies, a brick-built dragon, spell effects) as scene ops on one baseplate, then the engine places real parts and checks that everything connects. Estimated cost per large design, from `estimateDesignCost()` in `planner.ts` (prompt tokens counted at about 3.5 characters each; not measured on a paid run yet):

| Quality | Model | Per design | Worst case (one repair) | Test batch of 10 |
| --- | --- | --- | --- | --- |
| Standard | Claude Haiku | ~$0.004 | ~$0.008 | $0.04 to $0.08 |
| Premium | Claude Opus | ~$0.21 | ~$0.45 | $2.09 to $4.47 |

Without a key, a free keyword scene planner (`scene-templates.ts`) builds the scene from the same parts, and prompts that match a showcase scene (`showcase.ts`) get the hand-designed version.

Part numbers and colour codes follow LDraw naming but were written from memory, since LDraw's library couldn't be reached from the build machine. Check them against LDraw or BrickLink before the first real order.

## Going live

1. Import the repo in Vercel and set the variables in `.env.example`.
2. In Supabase > Authentication > URL configuration, set the site URL and add `https://your-domain.com/auth/callback`. Turn on the Google provider if wanted.
3. Make yourself staff: add your email to `ADMIN_EMAILS`.
4. Stripe: add test keys, then a webhook to `https://your-domain.com/api/stripe/webhook` for `checkout.session.completed` and `checkout.session.async_payment_succeeded`.
5. Resend: verify your sending domain and set `EMAIL_FROM`.
6. Supplier: apply to BuyMeBricks as a dropship partner. Until then, staff send orders with the manual or sandbox supplier.
