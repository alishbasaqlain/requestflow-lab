export type Status = "missing" | "received" | "approved";
export type Item = { name: string; status: Status };
export type Customer = {
  id: string;
  name: string;
  contact: string;
  due: string;
  items: Item[];
};
export type Mail = {
  client: string;
  status: "queued" | "cancelled" | "simulated";
  due: number;
  body: string;
};
export type Entry = { client: string; at: number; text: string };
export type Desk = { customers: Customer[]; mail: Mail[]; history: Entry[] };
export type View = Desk & { revision: number; role: "staff" | "client" };
export type Action = "submit" | "approve" | "return" | "queue" | "run";
export type Command = { action: Action; client: string; index?: number };
export class Fault extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export const waiting = (c: Customer) =>
  c.items.filter((i) => i.status === "missing");
export const done = (c: Customer) =>
  c.items.every((i) => i.status === "approved");
export const subject = (c: Customer) => "December records for " + c.name;
export function message(c: Customer) {
  return (
    "Hi " +
    c.contact +
    ",\n\nFor the December close, we still need the following from " +
    c.name +
    ":\n\n" +
    waiting(c)
      .map((i) => "• " + i.name)
      .join("\n") +
    "\n\nPlease send these through your portal by " +
    c.due +
    ".\n\nThank you,\nNorthline Books"
  );
}
export function seed(now = Date.now()): Desk {
  const customers: Customer[] = [
    [
      "alder",
      "Alder Coffee",
      "Mira",
      "Jan 5",
      "aam",
      "Business chequing|Payroll summary|Merchant statement",
    ],
    [
      "field",
      "Fieldwork Studio",
      "Imani",
      "Jan 5",
      "arm",
      "Sales ledger|Business chequing|Expense receipts",
    ],
    [
      "moss",
      "Moss & Finch",
      "June",
      "Jan 6",
      "rr",
      "Bank statement|Sales report",
    ],
    [
      "brass",
      "Brass Bicycle Co.",
      "Eli",
      "Jan 7",
      "mmam",
      "Business chequing|Payroll summary|Sales ledger|Supplier invoices",
    ],
    [
      "lake",
      "Lakeside Press",
      "Leo",
      "Jan 8",
      "aaa",
      "Bank statement|Sales report|Expense receipts",
    ],
    [
      "park",
      "Park Lane Floral",
      "Nia",
      "Jan 8",
      "am",
      "Sales ledger|Business chequing",
    ],
    [
      "west",
      "West End Goods",
      "Ari",
      "Jan 9",
      "aa",
      "Bank statement|Sales ledger",
    ],
  ].map(([id, name, contact, due, state, names]) => ({
    id,
    name,
    contact,
    due,
    items: names.split("|").map((name, i) => ({
      name,
      status:
        state[i] === "a"
          ? "approved"
          : state[i] === "r"
            ? "received"
            : "missing",
    })),
  }));
  const d: Desk = { customers, mail: [], history: [] };
  apply(d, { action: "queue", client: "alder" }, null, now);
  return d;
}
function log(d: Desk, c: Customer, at: number, text: string) {
  d.history.unshift({ client: c.id, at, text });
  d.history.length = Math.min(d.history.length, 100);
}
// The worker and HTTP commands run under the same workspace lock.
export function dispatch(d: Desk, now: number, only?: string) {
  let count = 0;
  for (const job of d.mail) {
    if (job.status !== "queued" || (only ? only !== job.client : job.due > now))
      continue;
    const c = d.customers.find((x) => x.id === job.client)!;
    if (!waiting(c).length) {
      job.status = "cancelled";
      job.body = "";
      log(d, c, now, "Reminder cancelled. No missing documents.");
    } else {
      job.status = "simulated";
      job.body = message(c);
      log(d, c, now, "Reminder moved to the demo outbox.");
    }
    count++;
  }
  return count;
}
export function apply(
  d: Desk,
  cmd: Command,
  scope: string | null,
  now = Date.now(),
) {
  const { action, client, index } = cmd;
  if (
    scope !== null
      ? scope !== client || action !== "submit"
      : action === "submit"
  )
    throw new Fault(403, "This role cannot do that.");
  const c = d.customers.find((x) => x.id === client);
  if (!c) throw new Fault(404, "Client not found.");
  const pending = d.mail.find(
    (m) => m.client === client && m.status === "queued",
  );
  if (action === "run") {
    if (!dispatch(d, now, client)) throw new Fault(409, "No pending reminder.");
    return;
  }
  if (action === "queue") {
    if (pending || !waiting(c).length)
      throw new Fault(409, "No new reminder needed.");
    d.mail.unshift({
      client,
      status: "queued",
      due: now + 15 * 60000,
      body: message(c),
    });
    const past = d.mail.filter((m) => m.status !== "queued").slice(0, 30);
    d.mail = [...d.mail.filter((m) => m.status === "queued"), ...past];
    log(
      d,
      c,
      now,
      "Reminder queued for " +
        waiting(c).length +
        (waiting(c).length === 1 ? " missing item." : " missing items."),
    );
    return;
  }
  if (typeof index !== "number" || !Number.isInteger(index) || !c.items[index])
    throw new Fault(400, "Choose a document.");
  const item = c.items[index];
  if (action === "submit" && item.status === "missing")
    item.status = "received";
  else if (action === "approve" && item.status === "received")
    item.status = "approved";
  else if (action === "return" && item.status === "received")
    item.status = "missing";
  else throw new Fault(409, "Invalid document transition.");
  log(
    d,
    c,
    now,
    {
      submit: "Client submitted ",
      approve: "Bookkeeper approved ",
      return: "Bookkeeper requested a replacement for ",
    }[action] +
      item.name +
      ".",
  );
  if (pending) {
    if (!waiting(c).length) dispatch(d, now, client);
    else pending.body = message(c);
  }
}
