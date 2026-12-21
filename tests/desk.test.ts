import { test } from "node:test";
import assert from "node:assert/strict";
import { seed, apply, dispatch, done, Fault } from "../lib/desk";
const submit = { action: "submit", client: "alder", index: 2 } as const;
test("last statement cancels the timer and waits for staff review", () => {
  const d = seed(0);
  apply(d, submit, "alder", 100);
  assert.equal(d.mail[0].status, "cancelled");
  assert.equal(dispatch(d, 999999), 0);
  assert.equal(done(d.customers[0]), false);
  apply(d, { ...submit, action: "approve" }, null);
  assert.equal(done(d.customers[0]), true);
});
test("partial submission rewrites the reminder and a second worker finds nothing", () => {
  const d = seed(0);
  apply(d, { action: "queue", client: "brass" }, null, 0);
  apply(d, { action: "submit", client: "brass", index: 0 }, "brass", 1);
  assert.equal(dispatch(d, 899999), 0);
  assert.equal(dispatch(d, 900000), 2);
  assert.doesNotMatch(d.mail[0].body, /chequing/);
  assert.match(d.mail[0].body, /Payroll summary/);
  assert.equal(dispatch(d, 900001), 0);
});
test("a staff member cannot impersonate a client or approve a missing file", () => {
  const d = seed();
  assert.throws(() => apply(d, submit, null), Fault);
  assert.throws(() => apply(d, { ...submit, action: "approve" }, null), Fault);
  assert.throws(() => apply(d, submit, "field"), Fault);
  assert.throws(() => apply(d, { ...submit, action: "run" }, "alder"), Fault);
});
test("returning a submission reopens it without silently scheduling mail", () => {
  const d = seed();
  apply(d, submit, "alder");
  apply(d, { ...submit, action: "return" }, null);
  assert.equal(d.customers[0].items[2].status, "missing");
  assert.equal(dispatch(d, Infinity), 0);
  apply(d, { action: "queue", client: "alder" }, null);
  assert.throws(
    () => apply(d, { action: "queue", client: "alder" }, null),
    Fault,
  );
});
