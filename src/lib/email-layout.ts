/**
 * The look of an email to a tenant: the message, the facts they need (amount, date, who to pay), and a button to My PG. Everything they need is in
 * the email itself, so they never have to open My PG; the button is only there if they want more. Plain, inline styles (email apps ignore the rest).
 */
export type EmailFact = [label: string, value: string];

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const multiline = (s: string) => esc(s).replace(/\n/g, "<br>");

export function renderEmail(o: { pg: string; lead: string; facts?: EmailFact[]; buttonLabel?: string; url?: string; openLine?: string; footer: string }): { html: string; text: string } {
  const facts = (o.facts ?? []).filter(([, v]) => v);
  const text = [
    o.lead,
    facts.length ? facts.map(([k, v]) => `${k}: ${v}`).join("\n") : "",
    o.url ? o.openLine ?? o.url : "",
    o.footer,
  ].filter(Boolean).join("\n\n");
  const rows = facts
    .map(([k, v]) => `<tr><td style="padding:10px 0;border-top:1px solid #e6ebf2;color:#5a6b85;font-size:15px">${esc(k)}</td><td style="padding:10px 0;border-top:1px solid #e6ebf2;text-align:right;font-weight:700;font-size:16px;color:#0c1f3a">${esc(v)}</td></tr>`)
    .join("");
  const html = `<!doctype html><html><body style="margin:0;background:#f3f6fa;font-family:Arial,Helvetica,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f6fa;padding:16px 0"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:14px;overflow:hidden">
<tr><td style="background:#0f4a40;color:#ffffff;padding:16px 22px;font-size:18px;font-weight:700">${esc(o.pg)}</td></tr>
<tr><td style="padding:22px">
<p style="margin:0 0 16px;font-size:17px;line-height:1.5;color:#0c1f3a">${multiline(o.lead)}</p>
${rows ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 18px">${rows}</table>` : ""}
${o.url ? `<p style="margin:0 0 6px"><a href="${esc(o.url)}" style="display:inline-block;background:#0f4a40;color:#ffffff;text-decoration:none;padding:12px 22px;border-radius:10px;font-weight:700;font-size:16px">${esc(o.buttonLabel ?? o.url)}</a></p>` : ""}
</td></tr>
<tr><td style="padding:14px 22px 20px;color:#8090a8;font-size:13px;border-top:1px solid #e6ebf2">${esc(o.footer)}</td></tr>
</table></td></tr></table></body></html>`;
  return { html, text };
}
