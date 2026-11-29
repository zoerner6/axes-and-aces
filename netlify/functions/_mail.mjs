// Sends one email through Resend (the RESEND_API_KEY secret on the Netlify site).
export async function sendMail({ to, subject, text, html }, { key = process.env.RESEND_API_KEY, fetchFn = fetch } = {}) {
  if (!key) throw new Error("RESEND_API_KEY is not set");
  const r = await fetchFn("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({ from: "Axes & Aces <reports@goldstandardweb.com>", to: [to], subject, text, html }),
  });
  if (!r.ok) throw new Error(`Resend said ${r.status}`);
  return true;
}
