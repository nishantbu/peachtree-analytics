import test from "node:test";
import assert from "node:assert";
import { scenario } from "./model.js";

test("elasticity 0 = baseline", () => assert.equal(scenario([{ price: 50, qty: 100 }], [50], 0).revenue, 5000));
test("price 0 gives 0, not NaN", () => assert.equal(scenario([{ price: 50, qty: 100 }], [0], 1.2).revenue, 0));
test("price up 10% at elasticity 1 keeps revenue flat", () => {
  const r = scenario([{ price: 100, qty: 100 }], [110], 1);
  assert.ok(Math.abs(r.revenue - 10000) < 1e-6); assert.ok(r.qty[0] < 100);
});
test("higher elasticity loses more volume", () =>
  assert.ok(scenario([{ price: 100, qty: 100 }], [120], 2).qty[0] < scenario([{ price: 100, qty: 100 }], [120], 0.5).qty[0]));
