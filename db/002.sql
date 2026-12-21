-- Independent sandbox projection. No customer names, card data or raw webhook bodies.
CREATE TABLE IF NOT EXISTS test_subscriptions (
  subscription_id text PRIMARY KEY,
  status text NOT NULL,
  event_time bigint NOT NULL,
  event_id text NOT NULL
);
CREATE TABLE IF NOT EXISTS test_events (
  event_id text PRIMARY KEY,
  recorded_at timestamptz NOT NULL DEFAULT now()
);
