import { Mail, Send, RefreshCw } from "lucide-react";
import { subject, type View } from "../lib/desk";
type Run = (action: string, index?: number, client?: string) => Promise<void>;

export const time = (n: number) =>
  new Date(n).toLocaleTimeString("en-CA", {
    hour: "numeric",
    minute: "2-digit",
  });
export function Mailbox({
  v,
  busy,
  act,
  open,
}: {
  v: View;
  busy: boolean;
  act: Run;
  open: (id: string) => void;
}) {
  const customers = v.customers;
  return (
    <section className="letters">
      {v.mail.length === 0 && <p>No reminders yet.</p>}
      {v.mail.map((m, i) => {
        const x = customers.find((c) => c.id === m.client)!;
        return (
          <article className="panel" key={i}>
            <div className="caption">
              <div className="between">
                <Mail />
                <span
                  className={
                    "pill " + (m.status === "queued" ? "missing" : "approved")
                  }
                >
                  {m.status === "simulated"
                    ? "Simulated delivery"
                    : m.status === "queued"
                      ? "Queued · " + time(m.due)
                      : "Cancelled"}
                </span>
              </div>
              <h3>{subject(x)}</h3>
              <p>
                To {x.contact} · {x.name}
              </p>
            </div>
            <pre>
              {m.body || "All requested files arrived before delivery."}
            </pre>
            <div className="foot">
              {m.status === "queued" && (
                <button
                  className="primary"
                  disabled={busy}
                  onClick={() => act("run", undefined, x.id)}
                >
                  <Send />
                  Simulate delivery now
                </button>
              )}
              <button
                onClick={() => {
                  open(x.id);
                }}
              >
                Open request
              </button>
            </div>
          </article>
        );
      })}
    </section>
  );
}
export function Timeline({
  v,
  busy,
  act,
}: {
  v: View;
  busy: boolean;
  act: Run;
}) {
  const customers = v.customers;
  return (
    <section className="panel history">
      <div className="between">
        <h2>Recent changes</h2>
        <button disabled={busy} onClick={() => act("read")}>
          <RefreshCw />
          Refresh
        </button>
      </div>
      {v.history.map((h, i) => (
        <div className="event" key={i}>
          <time>{time(h.at)}</time>
          <strong>{customers.find((x) => x.id === h.client)?.name}</strong>
          <span>{h.text}</span>
        </div>
      ))}
    </section>
  );
}
