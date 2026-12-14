/**
 * Emails through Resend's HTTP API. Without RESEND_API_KEY they're printed to the server log instead.
 */
import { BRAND, SITE_URL } from "./brand";
import { money } from "./pricing";
import type { OrderRow } from "./store";

const FROM = () => process.env.EMAIL_FROM || `${BRAND.name} <onboarding@resend.dev>`;

export async function sendEmail(to: string, subject: string, html: string) {
  if (!process.env.RESEND_API_KEY) {
    console.log(`[email, not sent: no RESEND_API_KEY] to=${to} subject=${subject}`);
    return { sent: false };
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({ from: FROM(), to: [to], subject, html }),
  });
  if (!res.ok) console.error("[email] failed", res.status, await res.text().catch(() => ""));
  return { sent: res.ok };
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const wrap = (body: string) =>
  `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#1c1917"><p style="font-weight:bold;font-size:18px;color:#ea580c">${BRAND.name}</p>${body}<p style="color:#78716c;font-size:12px;margin-top:32px">${esc(BRAND.disclaimer)}</p></div>`;

export const emails = {
  orderPaid: (o: OrderRow) => ({
    subject: `Order ${o.number} confirmed: ${o.title}`,
    html: wrap(
      `<p>Thanks for your order! We've got your payment of ${money(o.total_cents, o.currency)}.</p>
       <p><b>${esc(o.title)}</b>, ${o.piece_count} pieces.</p>
       <p>Our team checks every design before it's packed. You'll get another email when it ships.</p>
       <p><a href="${SITE_URL}/orders/${o.id}">See your order</a></p>`,
    ),
  }),
  orderShipped: (o: OrderRow) => ({
    subject: `Your ${o.title} kit is on its way`,
    html: wrap(
      `<p>Your order ${o.number} has shipped.</p>${o.tracking_url ? `<p><a href="${esc(o.tracking_url)}">Track the parcel</a></p>` : ""}
       <p>The instruction booklet is also online: <a href="${SITE_URL}/api/designs/${o.design_id}/files/pdf?v=${o.version}">download it here</a>.</p>`,
    ),
  }),
  staffNewOrder: (o: OrderRow) => ({
    subject: `New order to review: ${o.number}`,
    html: wrap(`<p>${esc(o.title)}, ${o.piece_count} pieces, ${money(o.total_cents, o.currency)}, ships to ${o.country}.</p><p><a href="${SITE_URL}/admin/orders/${o.id}">Review it</a></p>`),
  }),
};
