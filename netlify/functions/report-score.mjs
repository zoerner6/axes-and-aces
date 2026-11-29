// POST /.netlify/functions/report-score  {id, reason?}
// A player reports a leaderboard name. The name is hidden from every leaderboard right away and
// stays hidden until it is reviewed; the report is emailed to the team. To put a name back after
// review: update scores set hidden_at = null where id = <id>;
import { sql as realSql, json, preflight } from "./_db.mjs";
import { sendMail as realSend } from "./_mail.mjs";

export const REPORT_TO = "hello@goldstandardweb.com";
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export const make = ({ sql, sendMail }) => async (req) => {
  const pre = preflight(req); if (pre) return pre;
  if (req.method !== "POST") return json({ error: "Use POST" }, 405);
  let b;
  try { b = await req.json(); } catch { return json({ error: "Bad request" }, 400); }
  const id = String((b && b.id) ?? "");
  if (!/^\d{1,18}$/.test(id)) return json({ error: "Bad report" }, 400);
  const reason = String((b && b.reason) || "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 200);
  let row;
  try {
    const rows = await sql`update scores set hidden_at = coalesce(hidden_at, now()), reports = reports + 1
      where id = ${id} returning id, board, day, name, score, reports`;
    row = rows[0];
  } catch {
    return json({ error: "Could not send the report" }, 500);
  }
  if (!row) return json({ error: "That score is gone already" }, 404);
  const subject = `Axes & Aces: leaderboard name reported: "${row.name}"`;
  const lines = [
    `A player reported a leaderboard name. It is hidden from every leaderboard until you review it.`,
    ``,
    `Name: ${row.name}`,
    `Board: ${row.board}${row.day ? " (" + String(row.day).slice(0, 10) + ")" : ""}`,
    `Score: ${row.score}`,
    `Times reported: ${row.reports}`,
    `Reason given: ${reason || "(none)"}`,
    `Score id: ${row.id}`,
    ``,
    `Act within 24 hours. If the name is fine, put it back (Neon project axes-and-aces):`,
    `update scores set hidden_at = null where id = ${row.id};`,
    `If it breaks the rules, delete it: delete from scores where id = ${row.id};`,
  ];
  try {
    await sendMail({
      to: REPORT_TO,
      subject,
      text: lines.join("\n"),
      html: `<p>${lines.map(esc).join("<br>")}</p>`,
    });
  } catch {
    // The name is already hidden, which is what protects players. A failed email must not undo that,
    // and the row's reports count still shows it in the database.
  }
  return json({ ok: true });
};

export default make({ sql: realSql, sendMail: realSend });
