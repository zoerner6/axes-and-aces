import { test } from "node:test";
import assert from "node:assert/strict";
import { isOffensive, words } from "../netlify/functions/_filter.mjs";

test("ordinary names pass", () => {
  for (const n of ["Ace", "Sir Edward", "Dickens", "Hancock", "Peacock", "grape", "therapist", "Classic", "Cassandra",
    "Analyst", "Kirk", "Ace99", "Jaap", "Fukuda", "Niger", "Nigeria", "Scunthorpe", "Penistone", "Matsukaze",
    "Bass Player", "Assassin", "Sussex", "Cocktail", "Anna", "O'Brien", "Jean-Luc", "José", "李小龙", ""]) {
    assert.equal(isOffensive(n), false, n);
  }
});

test("strong words are caught anywhere, disguised or stretched", () => {
  for (const n of ["fuck", "xxFUCKxx", "f.u.c.k", "FUUUCK", "sh1t", "ShitHead", "b1tch", "$lut", "nigger", "n1gg3r",
    "faggot", "Hitler99", "asshole", "kkk", "Kill Yourself", "fück"]) {
    assert.equal(isOffensive(n), true, n);
  }
});

test("short words are caught only as whole words", () => {
  for (const n of ["Ass", "4ss", "BigDick", "big dick", "Nazi", "x_nazi_x", "Sexy Lady", "Cum", "rape"]) {
    assert.equal(isOffensive(n), true, n);
  }
  for (const n of ["Grass", "Dickinson", "Cumberland", "Drape", "Canal"]) assert.equal(isOffensive(n), false, n);
});

test("words() splits on spaces, punctuation and capitals", () => {
  assert.deepEqual(words("BigDick"), ["big", "dick"]);
  assert.ok(words("Ace99").includes("ace"));
  assert.ok(words("4ss").includes("ass"));
  assert.deepEqual(words(""), []);
});
