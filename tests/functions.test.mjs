import { test } from "node:test";
import assert from "node:assert/strict";
import { make as makeAdd } from "../netlify/functions/add-score.mjs";
import { make as makeGet } from "../netlify/functions/get-scores.mjs";
import { make as makeReport, REPORT_TO } from "../netlify/functions/report-score.mjs";
import { sendMail } from "../netlify/functions/_mail.mjs";
import { cleanName, preflight, json } from "../netlify/functions/_db.mjs";

// A stand-in for the database: records each query and returns what the test asks for.
function fakeSql(result = [], fail = false) {
  const calls = [];
  const sql = async (strings, ...values) => {
    calls.push({ text: strings.join("?"), values });
    if (fail) throw new Error("db down");
    return result;
  };
  sql.calls = calls;
  return sql;
}
const post = (url, body) => new Request(url, { method: "POST", headers: { "content-type": "application/json" }, body: typeof body === "string" ? body : JSON.stringify(body) });
const U = "https://axesandaces.com/.netlify/functions/";

test("add-score saves a clean name", async () => {
  const sql = fakeSql();
  const r = await makeAdd({ sql })(post(U + "add-score", { board: "daily", day: "2026-11-28", name: "Ace", score: 1200 }));
  assert.equal(r.status, 200);
  assert.deepEqual(sql.calls[0].values, ["daily", "2026-11-28", "Ace", 1200]);
});

test("add-score turns away an offensive name and saves nothing", async () => {
  const sql = fakeSql();
  for (const name of ["sh1t lord", "BigDick", "FUUUCK"]) {
    const r = await makeAdd({ sql })(post(U + "add-score", { board: "level", name, score: 5 }));
    assert.equal(r.status, 400);
    assert.match((await r.json()).error, /different name/);
  }
  assert.equal(sql.calls.length, 0);
});

test("add-score checks its input", async () => {
  const sql = fakeSql();
  const h = makeAdd({ sql });
  assert.equal((await h(new Request(U + "add-score"))).status, 405);
  assert.equal((await h(post(U + "add-score", "not json"))).status, 400);
  assert.equal((await h(post(U + "add-score", "null"))).status, 400);
  assert.equal((await h(post(U + "add-score", { board: "level", name: "", score: 1 }))).status, 400);
  assert.equal((await h(post(U + "add-score", { board: "level", name: "Ace", score: -1 }))).status, 400);
  assert.equal((await h(post(U + "add-score", { board: "level", name: "Ace", score: "x" }))).status, 400);
  assert.equal((await h(post(U + "add-score", { board: "daily", name: "Ace", score: 1 }))).status, 400);
  assert.equal((await h(new Request(U + "add-score", { method: "OPTIONS" }))).status, 204);
  assert.equal(sql.calls.length, 0);
  const r = await h(post(U + "add-score", { board: "made-up", day: "2026-11-28", name: "Ace", score: 1 }));
  assert.equal(r.status, 200);
  assert.equal(sql.calls[0].values[0], "daily");
  assert.equal((await makeAdd({ sql: fakeSql([], true) })(post(U + "add-score", { board: "level", name: "Ace", score: 1 }))).status, 500);
});

test("get-scores leaves out hidden and offensive names and returns ids", async () => {
  const rows = [{ id: 1n, name: "Ace", score: 9 }, { id: 2, name: "shithead", score: 8 }, { id: 3, name: "Bo", score: 7 }];
  const sql = fakeSql(rows);
  const r = await makeGet({ sql })(new Request(U + "get-scores?board=daily&day=2026-11-28"));
  const j = await r.json();
  assert.deepEqual(j.scores, [{ id: "1", name: "Ace", score: 9 }, { id: "3", name: "Bo", score: 7 }]);
  assert.match(sql.calls[0].text, /hidden_at is null/);
  assert.deepEqual(sql.calls[0].values, ["daily", "2026-11-28"]);
});

test("get-scores: all-time boards, bad board, errors, at most 20", async () => {
  const many = Array.from({ length: 30 }, (_, i) => ({ id: i, name: "P" + i, score: 100 - i }));
  const sql = fakeSql(many);
  const j = await (await makeGet({ sql })(new Request(U + "get-scores?board=level"))).json();
  assert.equal(j.scores.length, 20);
  assert.match(sql.calls[0].text, /hidden_at is null/);
  assert.deepEqual(sql.calls[0].values, ["level"]);
  const sql2 = fakeSql([]);
  await makeGet({ sql: sql2 })(new Request(U + "get-scores?board=nope"));
  assert.deepEqual(sql2.calls[0].values, ["daily"]);
  assert.equal((await makeGet({ sql: fakeSql([], true) })(new Request(U + "get-scores?board=level"))).status, 500);
  assert.equal((await makeGet({ sql })(new Request(U + "get-scores", { method: "OPTIONS" }))).status, 204);
});

test("report-score hides the name and emails the team", async () => {
  const row = { id: 7, board: "daily", day: new Date("2026-11-28T00:00:00Z"), name: "Bad <Name>", score: 50, reports: 1 };
  const sql = fakeSql([row]);
  const mails = [];
  const r = await makeReport({ sql, sendMail: async (m) => mails.push(m) })(post(U + "report-score", { id: "7", reason: "rude\nname" }));
  assert.equal(r.status, 200);
  assert.match(sql.calls[0].text, /set hidden_at = coalesce\(hidden_at, now\(\)\), reports = reports \+ 1/);
  assert.deepEqual(sql.calls[0].values, ["7"]);
  assert.equal(mails.length, 1);
  assert.equal(mails[0].to, REPORT_TO);
  assert.equal(REPORT_TO, "hello@goldstandardweb.com");
  assert.match(mails[0].text, /Name: Bad <Name>/);
  assert.match(mails[0].text, /Reason given: rude name/);
  assert.match(mails[0].text, /hidden_at = null where id = 7/);
  assert.match(mails[0].html, /Bad &lt;Name&gt;/);
  assert.doesNotMatch(mails[0].html, /<Name>/);
});

test("report-score still succeeds when the email fails (the name stays hidden)", async () => {
  const sql = fakeSql([{ id: 7, board: "level", day: null, name: "X", score: 1, reports: 2 }]);
  const r = await makeReport({ sql, sendMail: async () => { throw new Error("no mail"); } })(post(U + "report-score", { id: 7 }));
  assert.equal(r.status, 200);
});

test("report-score checks its input", async () => {
  const h = makeReport({ sql: fakeSql([]), sendMail: async () => {} });
  assert.equal((await h(new Request(U + "report-score"))).status, 405);
  assert.equal((await h(post(U + "report-score", "nope"))).status, 400);
  assert.equal((await h(post(U + "report-score", { id: "1; drop table scores" }))).status, 400);
  assert.equal((await h(post(U + "report-score", {}))).status, 400);
  assert.equal((await h(post(U + "report-score", { id: "99" }))).status, 404);
  assert.equal((await h(new Request(U + "report-score", { method: "OPTIONS" }))).status, 204);
  const broken = makeReport({ sql: fakeSql([], true), sendMail: async () => {} });
  assert.equal((await broken(post(U + "report-score", { id: "1" }))).status, 500);
});

test("sendMail posts to Resend and reports failures", async () => {
  let seen;
  const ok = await sendMail({ to: "a@b.c", subject: "s", text: "t", html: "<p>t</p>" },
    { key: "k", fetchFn: async (url, opts) => { seen = { url, opts }; return { ok: true }; } });
  assert.equal(ok, true);
  assert.equal(seen.url, "https://api.resend.com/emails");
  assert.equal(seen.opts.headers.authorization, "Bearer k");
  assert.deepEqual(JSON.parse(seen.opts.body).to, ["a@b.c"]);
  await assert.rejects(sendMail({ to: "a" }, { key: "k", fetchFn: async () => ({ ok: false, status: 422 }) }), /422/);
  await assert.rejects(sendMail({ to: "a" }, { key: "" }), /RESEND_API_KEY/);
});

test("shared helpers", async () => {
  assert.equal(cleanName("  <b>Ace</b>!!  "), "bAceb");
  assert.equal(cleanName(null), "");
  assert.equal(cleanName("x".repeat(40)).length, 20);
  assert.equal(preflight(new Request(U, { method: "GET" })), null);
  const r = json({ a: 1 }, 201);
  assert.equal(r.status, 201);
  assert.equal(r.headers.get("access-control-allow-origin"), "*");
});
