// The game is one HTML file. These tests check that its scripts still parse, and run the leaderboard's
// Report and Hide code on its own with a stand-in for the page.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const src = readFileSync(new URL("../dev/game.html", import.meta.url), "utf8");

test("every script in the game parses", () => {
  const scripts = [...src.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  assert.ok(scripts.length > 0);
  for (const s of scripts) assert.doesNotThrow(() => new vm.Script(s));
});

function leaderboard() {
  const start = src.indexOf("const REPORT_EMAIL=");
  const end = src.indexOf("async function lbPanel(");
  assert.ok(start > 0 && end > start, "leaderboard code found");
  const mem = {}; const toasts = []; const calls = []; const el = { innerHTML: "" };
  const ctx = {
    store: { get: (k, d) => (k in mem ? JSON.parse(mem[k]) : d), set: (k, v) => { mem[k] = JSON.stringify(v); } },
    fmt: (n) => String(n), toast: (m) => toasts.push(m), $: (id) => (id === "lbList" ? el : null),
    api: async (path, body) => { calls.push({ path, body }); if (ctx.fail) throw new Error("x"); return { ok: true }; },
    fail: false,
  };
  vm.createContext(ctx);
  vm.runInContext(src.slice(start, end) + "\nthis.lb={scoreList,lbHtml,lbAnswer,setAsk:a=>{lbAsk=a}};", ctx);
  return { ...ctx.lb, mem, toasts, calls, el, ctx };
}

const ROWS = [{ id: "1", name: "Ace", score: 30 }, { id: "2", name: "Bad Name", score: 20 }, { id: "3", name: "Bo", score: 10 }];

test("every other player's name has Report and Hide, your own does not", () => {
  const lb = leaderboard();
  const html = lb.scoreList(ROWS, "Ace");
  assert.equal((html.match(/data-act="lbReport"/g) || []).length, 2);
  assert.equal((html.match(/data-act="lbHide"/g) || []).length, 2);
  assert.match(html, /hello@goldstandardweb\.com/);
  assert.match(html, /within 24 hours/);
});

test("names are escaped", () => {
  const lb = leaderboard();
  const html = lb.scoreList([{ id: "9", name: '<img src=x onerror=alert(1)>"', score: 1 }], "");
  assert.doesNotMatch(html, /<img/);
  assert.match(html, /&lt;img/);
});

test("Hide this player hides that name on this device, and can be undone", async () => {
  const lb = leaderboard();
  lb.scoreList(ROWS, "Ace");
  lb.setAsk({ id: "2", kind: "hide" });
  assert.match(lb.lbHtml(), /Hide this player/);
  await lb.lbAnswer("2");
  assert.deepEqual(JSON.parse(lb.mem.hidden_players), ["bad name"]);
  assert.doesNotMatch(lb.el.innerHTML, /Bad Name/);
  assert.match(lb.el.innerHTML, /Show hidden players \(1\)/);
  assert.equal(lb.calls.length, 0, "hiding sends nothing");
  // The same player on a later list stays hidden.
  assert.doesNotMatch(lb.scoreList([{ id: "8", name: "bad name", score: 5 }], ""), /bad name<\/b>/);
});

test("Report hides the name and sends it to the server", async () => {
  const lb = leaderboard();
  lb.scoreList(ROWS, "Ace");
  lb.setAsk({ id: "2", kind: "report" });
  assert.match(lb.lbHtml(), /Report this name/);
  await lb.lbAnswer("2");
  assert.equal(JSON.stringify(lb.calls), JSON.stringify([{ path: "report-score", body: { id: "2" } }]));
  assert.doesNotMatch(lb.el.innerHTML, /Bad Name/);
  assert.match(lb.toasts.at(-1), /hidden while we review/);
});

test("Report offline still hides the name and gives the email", async () => {
  const lb = leaderboard();
  lb.ctx.fail = true;
  lb.scoreList(ROWS, "");
  lb.setAsk({ id: "3", kind: "report" });
  await lb.lbAnswer("3");
  assert.doesNotMatch(lb.el.innerHTML, />Bo</);
  assert.match(lb.toasts.at(-1), /hello@goldstandardweb\.com/);
});

test("empty and fully hidden lists", async () => {
  const lb = leaderboard();
  assert.match(lb.scoreList([], ""), /No scores yet/);
  lb.scoreList([{ id: "1", name: "Ace", score: 1 }], "");
  lb.setAsk({ id: "1", kind: "hide" });
  await lb.lbAnswer("1");
  assert.match(lb.el.innerHTML, /No other scores to show/);
  await lb.lbAnswer("1"); // no question open: nothing happens
});
