import { test, after } from "node:test";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import Stripe from "stripe";
import { verify, project } from "../lib/billing";
import { pool } from "../lib/store";
const secret = randomUUID();
function event(live = false) {
  const payload = JSON.stringify({
    id: randomUUID(),
    created: 101,
    livemode: live,
    type: "customer.subscription.updated",
    data: { object: { id: randomUUID(), status: "active" } },
  });
  const signature = Stripe.webhooks.generateTestHeaderString({
    payload,
    secret,
  });
  return { payload, signature };
}
test("Stripe SDK rejects changed bytes and live event mode", () => {
  const { payload, signature } = event();
  assert.equal(verify(payload, signature, secret)?.status, "active");
  assert.throws(() => verify(payload + " ", signature, secret), {
    status: 400,
  });
  const live = event(true);
  assert.throws(() => verify(live.payload, live.signature, secret), {
    status: 400,
  });
});
test(
  "replayed and older subscription events cannot undo a cancellation",
  { skip: process.env.TEST_DATABASE !== "isolated" },
  async () => {
    const e = event(),
      a = verify(e.payload, e.signature, secret)!;
    assert.equal(await project(a), "applied");
    assert.equal(await project(a), "duplicate");
    assert.equal(
      await project({
        ...a,
        id: randomUUID(),
        created: 99,
        status: "past_due",
      }),
      "ignored",
    );
    assert.equal(
      await project({ ...a, id: randomUUID(), status: "canceled" }),
      "applied",
    );
    assert.equal(
      await project({ ...a, id: randomUUID(), created: 105 }),
      "ignored",
    );
  },
);
after(() => pool.end());
