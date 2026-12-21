import { test, after } from "node:test";
import assert from "node:assert/strict";
import { openDesk, desk, redeem, pool, sweep } from "../lib/store";
import { seed } from "../lib/desk";
const database = process.env.TEST_DATABASE === "isolated" ? test : test.skip;
after(() => pool.end());
database(
  "redeem once, redact other clients, deny escalation and revoke on reset",
  async () => {
    const staff = await openDesk();
    const { invite } = await desk(
      staff,
      "staff",
      { action: "invite", client: "alder" },
      0,
    );
    const client = await redeem(invite!);
    await assert.rejects(redeem(invite!), { status: 401 });
    const { view } = await desk(client, "client");
    assert.deepEqual(
      view.customers.map((c) => c.id),
      ["alder"],
    );
    assert.deepEqual([view.mail, view.history], [[], []]);
    await assert.rejects(desk(client, "staff"), { status: 401 });
    await assert.rejects(desk(client, "client", { action: "reset" }, 0), {
      status: 403,
    });
    await assert.rejects(
      desk(
        client,
        "client",
        { action: "submit", client: "field", index: 2 },
        0,
      ),
      { status: 403 },
    );
    await desk(
      client,
      "client",
      { action: "submit", client: "alder", index: 2 },
      0,
    );
    const result = await desk(staff, "staff");
    assert.equal(result.view.mail[0].status, "cancelled");
    await desk(staff, "staff", { action: "reset" }, 1);
    await assert.rejects(desk(client, "client"), { status: 401 });
  },
);
database(
  "two simultaneous staff decisions at one revision have exactly one winner",
  async () => {
    const staff = await openDesk();
    const results = await Promise.allSettled(
      (["approve", "return"] as const).map((action) =>
        desk(staff, "staff", { action, client: "field", index: 1 }, 0),
      ),
    );
    assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
    assert.ok(
      results.some((r) => r.status === "rejected" && r.reason.status === 409),
    );
    assert.equal((await desk(staff, "staff")).view.revision, 1);
  },
);
database("two workers cannot produce two deliveries", async () => {
  const {
    rows: [row],
  } = await pool.query("INSERT INTO workspaces(data) VALUES($1) RETURNING id", [
    seed(0),
  ]);
  await Promise.all([sweep(), sweep()]);
  const {
    rows: [w],
  } = await pool.query("SELECT * FROM workspaces WHERE id=$1", [row.id]);
  assert.equal(w.revision, 1);
  assert.equal(w.data.mail[0].status, "simulated");
});
database(
  "a returning staff session processes overdue mail exactly once",
  async () => {
    const token = await openDesk();
    const digest = (await import("node:crypto"))
      .createHash("sha256")
      .update(token)
      .digest("hex");
    await pool.query(
      "UPDATE workspaces SET data=$1 WHERE id=(SELECT workspace FROM passes WHERE digest=$2)",
      [seed(0), digest],
    );
    const first = await desk(token, "staff"),
      again = await desk(token, "staff");
    assert.equal(first.view.mail[0].status, "simulated");
    assert.equal(first.view.revision, 1);
    assert.deepEqual(again.view, first.view);
  },
);
database(
  "issuing a new portal pass revokes the previous client session",
  async () => {
    const staff = await openDesk();
    const ticket = await desk(
      staff,
      "staff",
      { action: "invite", client: "alder" },
      0,
    );
    const old = await redeem(ticket.invite!);
    await desk(staff, "staff", { action: "invite", client: "alder" }, 0);
    await assert.rejects(desk(old, "client"), { status: 401 });
  },
);
