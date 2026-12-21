import Stripe from "stripe";
import { transaction } from "./store";
import { Fault } from "./desk";

export function verify(payload: string, signature: string, secret: string) {
  let event: Stripe.Event;
  try {
    event = Stripe.webhooks.constructEvent(payload, signature, secret);
  } catch {
    throw new Fault(400, "Invalid Stripe signature.");
  }
  if (event.livemode !== false)
    throw new Fault(400, "Only sandbox events are accepted.");
  switch (event.type) {
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted": {
      const sub = event.data.object;
      if (
        !sub.id ||
        !sub.status ||
        !event.id ||
        !Number.isSafeInteger(event.created)
      )
        throw new Fault(400, "Incomplete subscription event.");
      return {
        id: event.id,
        created: event.created,
        subscription: sub.id,
        status:
          event.type === "customer.subscription.deleted"
            ? "canceled"
            : sub.status,
      };
    }
    default:
      return null;
  }
}
// A cancellation is terminal for this subscription ID. Nonterminal events
// with the same timestamp keep the first observed state until reconciliation.
export async function project(event: NonNullable<ReturnType<typeof verify>>) {
  return transaction(async (tx) => {
    const saved = await tx.query(
      "INSERT INTO test_events(event_id) VALUES($1) ON CONFLICT DO NOTHING",
      [event.id],
    );
    if (!saved.rowCount) return "duplicate";
    const updated = await tx.query(
      `INSERT INTO test_subscriptions VALUES($1,$2,$3,$4)
 ON CONFLICT(subscription_id) DO UPDATE SET status=excluded.status,event_time=excluded.event_time,event_id=excluded.event_id
 WHERE test_subscriptions.status <> 'canceled' AND
 (excluded.event_time > test_subscriptions.event_time OR excluded.status='canceled')`,
      [event.subscription, event.status, event.created, event.id],
    );
    return updated.rowCount ? "applied" : "ignored";
  });
}
