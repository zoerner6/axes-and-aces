// POST /.netlify/functions/add-score  {board, day, name, score}
import { sql as realSql, json, cleanName, preflight, BOARDS, isDaily } from "./_db.mjs";
import { isOffensive } from "./_filter.mjs";

export const make = ({ sql }) => async (req) => {
  const pre = preflight(req); if (pre) return pre;
  if (req.method !== "POST") return json({ error: "Use POST" }, 405);
  let b;
  try { b = await req.json(); } catch { return json({ error: "Bad request" }, 400); }
  if (!b || typeof b !== "object") return json({ error: "Bad request" }, 400);
  // Boards are a fixed list so a caller cannot invent one.
  const board = BOARDS.includes(b.board) ? b.board : "daily";
  const name = cleanName(b.name);
  const score = Math.floor(Number(b.score));
  const daily = isDaily(board);
  const day = daily && /^\d{4}-\d{2}-\d{2}$/.test(b.day || "") ? b.day : null;
  if (!name) return json({ error: "Pick a name" }, 400);
  // Word filter (App Store guideline 1.2). Every other player sees this name.
  if (isOffensive(name)) return json({ error: "Please pick a different name." }, 400);
  if (!Number.isFinite(score) || score < 0 || score > 10000000) return json({ error: "Bad score" }, 400);
  if (daily && !day) return json({ error: "Missing day" }, 400);
  try {
    await sql`insert into scores (board, day, name, score) values (${board}, ${day}, ${name}, ${score})`;
    return json({ ok: true });
  } catch {
    return json({ error: "Could not save score" }, 500);
  }
};

export default make({ sql: realSql });
