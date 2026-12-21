"use client";
import { useState, useRef, useEffect } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  ChevronRight,
  Clock3,
  FileText,
  RotateCcw,
  Search,
  Send,
  Inbox,
  History,
  Files,
  CheckCircle2,
  ArrowRight,
  Mail,
  RefreshCw,
  Undo2,
} from "lucide-react";
import {
  done,
  waiting,
  subject,
  type Customer,
  type View,
  type Item,
} from "../lib/desk";

type Tab = "Requests" | "Outbox" | "Activity";
const tabs = { Requests: Files, Outbox: Inbox, Activity: History };
const label = {
  missing: "Missing",
  received: "In review",
  approved: "Approved",
};
const time = (n: number) =>
  new Date(n).toLocaleTimeString("en-CA", {
    hour: "numeric",
    minute: "2-digit",
  });
const summary = (c: Customer) =>
  done(c) ? "Complete" : waiting(c).length ? "Waiting" : "In review";
function Stamp({ c }: { c: Customer }) {
  return (
    <span aria-hidden className={"stamp " + c.id}>
      {c.name
        .split(" ")
        .filter((s) => s !== "&")
        .slice(0, 2)
        .map((s) => s[0])
        .join("")}
    </span>
  );
}
async function request(
  action: string,
  params: Record<string, unknown> = {},
): Promise<{ view: View; invite?: string }> {
  const res = await fetch("/api/desk", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Desk": "1" },
    body: JSON.stringify({ action, ...params }),
  });
  const result = await res.json();
  if (!res.ok)
    throw Object.assign(new Error(result.error), { status: res.status });
  return result;
}
export default function Page() {
  const [v, set] = useState<View>(),
    [tab, select] = useState<Tab>("Requests"),
    [id, focus] = useState("alder"),
    [q, search] = useState(""),
    [filter, filterBy] = useState("All");
  const [error, fail] = useState(""),
    [busy, lock] = useState(false),
    [ask, confirm] = useState(false),
    [notice, say] = useState("");
  const initial = useRef(false);
  const portal = v?.role === "client";
  const customers = v?.customers ?? [];
  const shown = customers.filter(
    (c) =>
      (filter === "All" || summary(c) === filter) &&
      c.name.toLowerCase().includes(q.trim().toLowerCase()),
  );
  const c =
    (tab === "Requests" ? shown : customers).find((x) => x.id === id) ??
    (tab === "Requests" ? shown : customers)[0];
  const pending = v?.mail.filter((m) => m.status === "queued") ?? [];
  const current = v?.mail.find((m) => m.client === c?.id);
  function navigate(t: Tab) {
    select(t);
    filterBy("All");
    search("");
    say("");
    fail("");
    confirm(false);
  }
  function detail() {
    if (matchMedia("(max-width: 780px)").matches)
      requestAnimationFrame(() =>
        document.getElementById("detail")?.scrollIntoView({ block: "start" }),
      );
  }
  async function act(action: string, index?: number, client = c?.id) {
    if (busy) return;
    lock(true);
    fail("");
    say("");
    confirm(false);
    try {
      let r = await request(action, {
        revision: v?.revision,
        client,
        index,
        portal: action === "open" ? false : !!portal,
      });
      if (r.invite)
        r = await request("redeem", { portal: true, invite: r.invite });
      set(r.view);
      if (["invite", "open", "reset"].includes(action)) {
        navigate("Requests");
        focus(action === "reset" ? "alder" : (client ?? "alder"));
        window.scrollTo(0, 0);
      }
      if (action === "submit")
        say("Sample received. Return to the desk to review it.");
      if (action === "open" && portal) {
        say("Back at the desk. The checklist and reminders are up to date.");
        detail();
      }
      if (action === "approve") say("Document approved.");
      if (action === "return")
        say("Replacement requested. The sample can be submitted again.");
      if (action === "run")
        say("Preview delivered to the demo outbox. No email left the app.");
      if (action === "queue") say("Reminder queued. Preview it in the outbox.");
      if (action === "reset") say("Sample data restored.");
    } catch (e) {
      const err = e as Error & { status?: number };
      if (err.status === 409 || err.status === 401) {
        try {
          set(
            (
              await request(portal && err.status !== 401 ? "read" : "open", {
                portal: portal && err.status !== 401,
              })
            ).view,
          );
        } catch {}
      }
      fail(err.message || "Connection interrupted. Refresh and retry.");
    } finally {
      lock(false);
    }
  }
  useEffect(() => {
    if (!initial.current) {
      initial.current = true;
      void act("open");
    }
  }, []);
  const count = (s: string) => customers.filter((c) => summary(c) === s).length;
  const items = customers.flatMap((c) => c.items);
  const received = items.filter((i) => i.status !== "missing").length;
  function item(i: Item, k: number) {
    return (
      <li key={i.name}>
        <div className="row">
          <FileText size={17} />
          <div>
            <strong>{i.name}</strong>
            <small>December 2026</small>
          </div>
        </div>
        <div className="tools">
          {portal && i.status === "missing" ? (
            <button
              className="primary"
              disabled={busy}
              onClick={() => act("submit", k)}
            >
              Submit sample <ArrowUpRight />
            </button>
          ) : !portal && i.status === "received" ? (
            <>
              <button
                className="approve"
                disabled={busy}
                onClick={() => act("approve", k)}
              >
                <Check />
                Approve
              </button>
              <button
                title="Ask for a replacement"
                aria-label={"Return " + i.name}
                disabled={busy}
                onClick={() => act("return", k)}
              >
                <Undo2 />
              </button>
            </>
          ) : (
            <span className={"pill " + i.status}>
              {i.status === "approved" && <Check />}
              {label[i.status]}
            </span>
          )}
        </div>
      </li>
    );
  }
  return (
    <>
      <header>
        <div className="wrap bar">
          <div className="brand">
            <span className="mark">
              <i />
              <i />
              <i />
            </span>
            RequestFlow<span className="lab">Lab</span>
          </div>
          {v && !portal && (
            <nav>
              {(Object.keys(tabs) as Tab[]).map((t) => {
                const Icon = tabs[t];
                return (
                  <button
                    key={t}
                    aria-current={tab === t ? "page" : undefined}
                    onClick={() => navigate(t)}
                  >
                    <Icon />
                    {t}
                    {t === "Outbox" && pending.length > 0 && (
                      <b>{pending.length}</b>
                    )}
                  </button>
                );
              })}
            </nav>
          )}
          {v &&
            (portal ? (
              <button
                className="back"
                disabled={busy}
                onClick={() => act("open")}
              >
                <ArrowLeft />
                Back to desk
              </button>
            ) : (
              <button className="ghost" onClick={() => confirm(true)}>
                <RotateCcw />
                Reset demo
              </button>
            ))}
        </div>
      </header>
      <main className="wrap">
        {ask && (
          <aside>
            Restore the seven sample clients and clear this desk’s history?
            <button onClick={() => confirm(false)}>Keep changes</button>
            <button disabled={busy} onClick={() => act("reset")}>
              Restore samples
            </button>
          </aside>
        )}
        {error && (
          <aside role="alert">
            {error}
            <button disabled={busy} onClick={() => act("open")}>
              Reload desk
            </button>
          </aside>
        )}
        {!v && !error && (
          <div className="loading" role="status">
            Opening your sample workspace…
          </div>
        )}
        {v && (
          <>
            <div className="title">
              <div>
                <div className="overline">
                  <span className="dot" />
                  {portal ? "Client portal · " + c.name : "Northline Books"}
                </div>
                <h1>
                  {portal
                    ? "Your December files"
                    : tab === "Requests"
                      ? "December close"
                      : tab === "Outbox"
                        ? "Reminder outbox"
                        : "Activity log"}
                </h1>
              </div>
              {tab === "Requests" && !portal ? (
                <div className="progress">
                  <div>
                    <strong>
                      {received} of {items.length}
                    </strong>{" "}
                    files received{" "}
                    <b>{Math.round((100 * received) / items.length)}%</b>
                  </div>
                  <div className="rail">
                    <span
                      style={{ width: (received / items.length) * 100 + "%" }}
                    />
                  </div>
                </div>
              ) : (
                <span className="note">
                  Fictional data · Email delivery off
                </span>
              )}
            </div>
            {notice && (
              <aside role="status">
                <CheckCircle2 />
                {notice}
                <button className="dismiss" onClick={() => say("")}>
                  Dismiss
                </button>
              </aside>
            )}
            {portal ? (
              <section className="panel portal">
                <div className="caption">
                  <h2>Hi {c.contact},</h2>
                  <p>
                    {waiting(c).length
                      ? "Please submit the missing files by " +
                        c.due +
                        ". Use the sample button to try a submission."
                      : "Everything is in. Your bookkeeper will review the files."}
                  </p>
                </div>
                <ul>{c.items.map(item)}</ul>
                <div className="foot">
                  <button
                    className="primary"
                    disabled={busy}
                    onClick={() => act("open")}
                  >
                    Return to desk <ArrowRight />
                  </button>
                </div>
              </section>
            ) : tab === "Requests" ? (
              <>
                <div className="cols">
                  <section className="panel list">
                    <div className="listhead">
                      <h2>
                        Clients <span>{customers.length}</span>
                      </h2>
                      <label>
                        <Search />
                        <input
                          type="search"
                          placeholder="Find a client"
                          aria-label="Find a client"
                          value={q}
                          onChange={(e) => search(e.target.value)}
                        />
                      </label>
                    </div>
                    <div className="filters">
                      {["All", "Waiting", "In review", "Complete"].map((f) => (
                        <button
                          key={f}
                          onClick={() => filterBy(f)}
                          aria-pressed={filter === f}
                        >
                          {f}
                          {f !== "All" && <span>{count(f)}</span>}
                        </button>
                      ))}
                    </div>
                    {shown.map((x) => (
                      <button
                        className="customer"
                        key={x.id}
                        aria-pressed={c?.id === x.id}
                        onClick={() => {
                          focus(x.id);
                          say("");
                          detail();
                        }}
                      >
                        <Stamp c={x} />
                        <span className="who">
                          <strong>{x.name}</strong>
                          <small>
                            {x.items.length - waiting(x).length}/
                            {x.items.length} received
                          </small>
                        </span>
                        <span
                          className={
                            "state " +
                            (done(x)
                              ? "good"
                              : waiting(x).length
                                ? "wait"
                                : "review")
                          }
                        >
                          {summary(x)}
                        </span>
                        <ChevronRight />
                      </button>
                    ))}
                    {!shown.length && (
                      <p className="empty">
                        No matching clients.{" "}
                        <button onClick={() => navigate("Requests")}>
                          Clear filters
                        </button>
                      </p>
                    )}
                  </section>
                  <section id="detail" className="panel detail">
                    {!c ? (
                      <div className="empty">
                        Choose a client to see their checklist.
                      </div>
                    ) : (
                      <>
                        <div className="caption">
                          <div className="between">
                            <div>
                              <div className="eyebrow">Document request</div>
                              <h2>{c.name}</h2>
                            </div>
                            <button
                              disabled={busy}
                              className="primary"
                              onClick={() => act("invite")}
                            >
                              Try client view <ArrowUpRight />
                            </button>
                          </div>
                          <p>
                            {c.contact} · Due {c.due}, 2027
                          </p>
                        </div>
                        <ul>{c.items.map(item)}</ul>
                        <div className="foot">
                          {waiting(c).length ? (
                            <div className="reminder">
                              <div className="row">
                                <Clock3 />
                                <strong>
                                  {current?.status === "queued"
                                    ? "Reminder queued"
                                    : "Missing documents"}
                                </strong>
                              </div>
                              <p>
                                {current?.status === "queued"
                                  ? "Due at " +
                                    time(current.due) +
                                    ". Submit the last missing sample from client view to cancel it."
                                  : "Send a reminder for the " +
                                    waiting(c).length +
                                    " missing " +
                                    (waiting(c).length === 1
                                      ? "document."
                                      : "documents.")}
                              </p>
                              {current?.status === "queued" ? (
                                <button
                                  className="text"
                                  onClick={() => navigate("Outbox")}
                                >
                                  Preview email <ArrowRight />
                                </button>
                              ) : (
                                <button
                                  onClick={() => act("queue")}
                                  disabled={busy}
                                >
                                  Queue reminder
                                </button>
                              )}
                            </div>
                          ) : (
                            <div className="success">
                              <CheckCircle2 />
                              <strong>
                                {done(c)
                                  ? "All documents approved"
                                  : "All files received"}
                              </strong>
                              <p>
                                {current?.status === "cancelled"
                                  ? "Reminder cancelled. "
                                  : ""}
                                {done(c)
                                  ? "This client is ready for close."
                                  : "Review each submission above."}
                              </p>
                            </div>
                          )}
                        </div>
                      </>
                    )}
                  </section>
                </div>
              </>
            ) : tab === "Outbox" ? (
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
                              "pill " +
                              (m.status === "queued" ? "missing" : "approved")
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
                        {m.body ||
                          "All requested files arrived before delivery."}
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
                            navigate("Requests");
                            focus(x.id);
                            detail();
                          }}
                        >
                          Open request
                        </button>
                      </div>
                    </article>
                  );
                })}
              </section>
            ) : (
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
                    <strong>
                      {customers.find((x) => x.id === h.client)?.name}
                    </strong>
                    <span>{h.text}</span>
                  </div>
                ))}
              </section>
            )}
            <footer>
              Demo workspace · Sample records only · No external email{" "}
              <a
                href="https://github.com/alishbasaqlain/requestflow-lab"
                target="_blank"
                rel="noreferrer"
              >
                View source <ArrowUpRight />
              </a>
            </footer>
          </>
        )}
      </main>
    </>
  );
}
