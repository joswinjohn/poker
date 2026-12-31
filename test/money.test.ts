import assert from "node:assert/strict";
import { test } from "node:test";
import { formatMoney, parseAmount, summarize, type Player } from "../src/money.ts";

const p = (buyIns: number, chips: string): Player => ({ id: `${buyIns}${chips}`, name: "x", buyIns, chips, settledNet: null });
const buyIn = 2000;

test("nets are cash out minus everything bought in", () => {
  const s = summarize([p(1, "65"), p(2, "0"), p(1, "15")], buyIn);
  assert.deepEqual(s.results.map((r) => r.net), [4500, -4000, -500]);
  assert.equal(s.pot, 8000);
  assert.equal(s.difference, 0);
});

test("uncounted players have no net, and zero counts as counted", () => {
  const s = summarize([p(1, ""), p(1, "0"), p(1, "abc")], buyIn);
  assert.deepEqual(s.results.map((r) => r.net), [null, -2000, null]);
  assert.equal(s.uncounted, 2);
});

test("reports chips over and short", () => {
  assert.equal(summarize([p(1, "25"), p(1, "20")], buyIn).difference, 500);
  assert.equal(summarize([p(1, "15.50"), p(1, "20")], buyIn).difference, -450);
});

test("reads typed amounts", () => {
  assert.equal(parseAmount("1,250"), 1250);
  assert.equal(parseAmount("12,50"), 12.5);
  assert.equal(parseAmount(" .5 "), 0.5);
  for (const bad of ["", "-5", "1e5", "1,2,3", "."]) assert.equal(parseAmount(bad), null);
});

test("formats money", () => {
  assert.equal(formatMoney(-123450, "$"), "$1,234.50");
  assert.equal(formatMoney(2000, "$"), "$20");
});
