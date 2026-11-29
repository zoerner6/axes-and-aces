// GET /.netlify/functions/get-scores?board=daily&day=2026-10-31  -> top 20 scores
// Reported names (hidden_at set) stay hidden until reviewed. Names posted before the word filter
// existed are checked again here, so an old offensive name never shows either.
import { sql as realSql, json, preflight, BOARDS, isDaily } from "./_db.mjs";
import { isOffensive } from "./_filter.mjs";

export const make = ({ sql }) => async (req) => {
  const pre = preflight(req); if (pre) return pre;
  const u = new URL(req.url);
  const asked = u.searchParams.get("board");
  const board = BOARDS.includes(asked) ? asked : "daily";
  const day = u.searchParams.get("day");
  try {
    const rows = isDaily(board) && /^\d{4}-\d{2}-\d{2}$/.test(day || "")
      ? await sql`select id, name, score from scores where board = ${board} and day = ${day} and hidden_at is null order by score desc, created_at asc limit 30`
      : await sql`select id, name, score from scores where board = ${board} and hidden_at is null order by score desc, created_at asc limit 30`;
    const scores = rows
      .filter((r) => !isOffensive(r.name))
      .slice(0, 20)
      .map((r) => ({ id: String(r.id), name: r.name, score: r.score }));
    return json({ scores });
  } catch {
    return json({ error: "Could not load scores" }, 500);
  }
};

export default make({ sql: realSql });
