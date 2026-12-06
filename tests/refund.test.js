import { test } from "node:test";
import assert from "node:assert/strict";
import { refund } from "../src/refund.js";

test("a normal refund goes through", () => {
  assert.equal(refund(100, 0, 30), 30);
});

test("cumulative refunds never exceed the original charge", () => {
  assert.equal(refund(100, 80, 50), 20);
  assert.equal(refund(100, 100, 10), 0);
});
