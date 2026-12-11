import test from "node:test";
import assert from "node:assert";
import { filterRows, money, num, pct, sortRows } from "./ui.js";

const rows = [{ a: "Wade Calloway", b: "Nashville", n: 3 }, { a: "June Hartley", b: "Austin", n: null }, { a: "Beau Sutton", b: "Tulsa", n: 1 }];
const cols = [{ key: "a" }, { key: "b" }];

test("blank query keeps all", () => assert.equal(filterRows(rows, cols, "  ").length, 3));
test("case-insensitive, any column", () => assert.equal(filterRows(rows, cols, "austin").length, 1));
test("unknowns render blank, never 0", () => {
  assert.equal(money(null), ""); assert.equal(num(undefined), ""); assert.equal(pct(NaN), "");
  assert.equal(money(1234.5), "$1,235"); assert.equal(pct(42.04), "42.0%");
});
test("sort puts blanks last both ways", () => {
  assert.deepEqual(sortRows(rows, "n", 1).map(r => r.n), [1, 3, null]);
  assert.deepEqual(sortRows(rows, "n", -1).map(r => r.n), [3, 1, null]);
});
