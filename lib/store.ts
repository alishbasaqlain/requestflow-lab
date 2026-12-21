import { Pool, type PoolClient } from "pg";
import { randomBytes, createHash } from "node:crypto";
import {
  apply,
  dispatch,
  Fault,
  seed,
  type Command,
  type Desk,
  type View,
} from "./desk";
export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 3,
  idleTimeoutMillis: 5000,
  connectionTimeoutMillis: 12000,
});
pool.on("error", () => console.error("Idle database connection closed"));
export async function transaction<T>(fn: (tx: PoolClient) => Promise<T>) {
  const tx = await pool.connect();
  try {
    await tx.query("BEGIN");
    const out = await fn(tx);
    await tx.query("COMMIT");
    return out;
  } catch (e) {
    await tx.query("ROLLBACK");
    throw e;
  } finally {
    tx.release();
  }
}
const hash = (v: string) => createHash("sha256").update(v).digest("hex");
const expired = () => new Fault(401, "This session expired. Start a new demo.");
async function issue(
  tx: PoolClient,
  id: string,
  kind: "staff" | "invite" | "client",
  client: string | null,
) {
  const token = randomBytes(32).toString("base64url");
  await tx.query("INSERT INTO passes VALUES ($1,$2,$3,$4,now()+$5::interval)", [
    hash(token),
    id,
    kind,
    client,
    kind === "invite" ? "2 minutes" : "24 hours",
  ]);
  return token;
}
export function openDesk() {
  return transaction(async (tx) => {
    await tx.query("SELECT pg_advisory_xact_lock(162047)");
    await tx.query("DELETE FROM workspaces WHERE expires_at<=now()");
    const { rows } = await tx.query(
      "SELECT count(*)::int AS n FROM workspaces",
    );
    if (rows[0].n >= 1500)
      throw new Fault(429, "Demo is at capacity. Try again later.");
    const {
      rows: [w],
    } = await tx.query("INSERT INTO workspaces(data) VALUES($1) RETURNING id", [
      seed(),
    ]);
    return issue(tx, w.id, "staff", null);
  });
}
export function redeem(invite: string) {
  return transaction(async (tx) => {
    const {
      rows: [pass],
    } = await tx.query(
      "DELETE FROM passes WHERE digest=$1 AND kind='invite' AND expires_at>now() RETURNING workspace,client",
      [hash(invite)],
    );
    if (!pass) throw expired();
    return issue(tx, pass.workspace, "client", pass.client);
  });
}
type RequestAction =
  Command | { action: "invite"; client: string } | { action: "reset" };
export function desk(
  token: string,
  kind: "client" | "staff",
  cmd?: RequestAction,
  expected?: number,
): Promise<{ view: View; invite?: string }> {
  return transaction(async (tx) => {
    const {
      rows: [row],
    } = await tx.query(
      `SELECT w.*,p.client FROM workspaces w JOIN passes p ON w.id=p.workspace
 WHERE p.digest=$1 AND p.kind=$2 AND p.expires_at>now() AND w.expires_at>now() FOR UPDATE OF w`,
      [hash(token), kind],
    );
    if (!row) throw expired();
    let data: Desk = row.data;
    let invite: string | undefined;
    if (!cmd && kind === "staff" && dispatch(data, Date.now()) > 0) {
      await tx.query(
        "UPDATE workspaces SET data=$1,revision=revision+1 WHERE id=$2",
        [data, row.id],
      );
      row.revision++;
    }
    if (cmd) {
      if (row.revision !== expected)
        throw new Fault(
          409,
          "Another tab changed this desk. Review the latest state and retry.",
        );
      if (kind === "client" && cmd.action !== "submit")
        throw new Fault(403, "Staff only.");
      if (cmd.action === "invite") {
        if (!data.customers.some((c) => c.id === cmd.client))
          throw new Fault(404, "Client not found.");
        await tx.query(
          "DELETE FROM passes WHERE workspace=$1 AND client=$2 AND kind IN ('invite','client')",
          [row.id, cmd.client],
        );
        invite = await issue(tx, row.id, "invite", cmd.client);
      } else {
        if (cmd.action === "reset") {
          await tx.query(
            "DELETE FROM passes WHERE workspace=$1 AND kind<>'staff'",
            [row.id],
          );
          data = seed();
        } else apply(data, cmd, row.client);
        await tx.query(
          "UPDATE workspaces SET data=$1, revision=revision+1 WHERE id=$2",
          [data, row.id],
        );
        row.revision++;
      }
    }
    if (kind === "client") {
      // A reset may have revoked the pass while this transaction waited for the lock.
      if (
        !(await tx.query("SELECT 1 FROM passes WHERE digest=$1", [hash(token)]))
          .rowCount
      )
        throw expired();
      data = {
        customers: data.customers.filter((c) => c.id === row.client),
        history: [],
        mail: [],
      };
    }
    return { view: { ...data, revision: row.revision, role: kind }, invite };
  });
}
export function sweep() {
  return transaction(async (tx) => {
    await tx.query("DELETE FROM workspaces WHERE expires_at<=now()");
    await tx.query("DELETE FROM passes WHERE expires_at<=now()");
    const now = Date.now();
    const { rows } = await tx.query(
      `SELECT id,data FROM workspaces WHERE EXISTS(
 SELECT 1 FROM jsonb_array_elements(data->'mail') m WHERE m->>'status'='queued' AND (m->>'due')::bigint<=$1)
 ORDER BY expires_at LIMIT 100 FOR UPDATE SKIP LOCKED`,
      [now],
    );
    let processed = 0;
    for (const r of rows) {
      processed += dispatch(r.data, now);
      await tx.query(
        "UPDATE workspaces SET data=$1, revision=revision+1 WHERE id=$2",
        [r.data, r.id],
      );
    }
    return processed;
  });
}
