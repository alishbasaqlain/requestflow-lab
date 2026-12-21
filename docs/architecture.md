# How a missing statement becomes a review task

[Back to the project](../README.md) · [Live desk](https://requestflow-lab.vercel.app/)

The month is the unit of work. There are seven customers and nineteen requested files, so a single PostgreSQL row can hold a bounded snapshot of their checklists, reminders and recent activity. The browser submits a command and the revision it saw. The server owns the resulting state.

```mermaid
flowchart TD
    S["Staff desk"] --> A["Next.js command handler"]
    C["Client portal"] --> A
    A --> P["Resolve session and scope"]
    P --> L["Lock workspace row"]
    L --> V{"Revision current?"}
    V -->|No| R["409 and refresh"]
    V -->|Yes| D["Validate role and transition"]
    D --> M["Recheck missing items"]
    M --> W["Save snapshot and increment revision"]
    J["Scheduled worker"] --> K["Lock due rows and skip busy desks"]
    K --> M
    W --> B["PostgreSQL"]
```

## Two tabs, one decision

Imagine two tabs at revision 4. One approves a file while the other asks for a replacement. Each request locks the row before comparing the revision. The winner changes the state and commits revision 5. The second transaction sees 5, rolls back and returns 409. The UI fetches the latest snapshot and leaves the next choice to the reviewer.

A database lock also orders a worker and a submission. If the submission commits first, the next worker sees the updated checklist. If delivery already committed, history keeps that delivery. An email that has already gone out cannot be recalled.

```mermaid
stateDiagram-v2
    [*] --> Missing
    Missing --> Received: Client submits sample
    Received --> Approved: Staff approves
    Received --> Missing: Staff requests replacement
    Approved --> [*]
```

| Command | Allowed actor | Result |
| --- | --- | --- |
| Open | New visitor | Separate demo workspace or resume the same one |
| Invite | Staff | Single-use pass scoped to one client for two minutes |
| Redeem | Pass holder | Exchange for a client session in one transaction |
| Submit | Matching client | Receive one missing item and update or cancel the pending reminder |
| Approve or return | Staff | Resolve a received item |
| Queue | Staff | One pending reminder per client with missing items |
| Run | Staff | Recheck missing items and simulate delivery immediately |
| Reset | Staff | Replace sample data and revoke client passes |

### Session boundaries

Opaque random tokens travel in HTTP-only, SameSite Strict cookies on the deployed site. PostgreSQL stores digests. A client response includes one checklist and empty mail and activity arrays. A new invite replaces the previous pass for that client. Sessions expire with the 24-hour workspace. A new demo and the scheduled sweep remove expired workspaces. The service caps active workspaces at 1,500.

The same browser can play both parts because the visitor owns this demo workspace. The staff cookie survives the switch. This demonstrates scoped sessions and server-side permissions. Real customers would need independent identities, organization membership, invitation delivery and account recovery. The sample button changes a status and transfers no file bytes.

## Timing and delivery

A reminder becomes eligible after 15 minutes. The staff page refreshes at the next deadline and the server processes due reminders on staff reads. Inactive workspaces rely on a daily cleanup and delivery sweep. It takes up to 100 available rows per invocation with `FOR UPDATE SKIP LOCKED`. Run `npm run worker` for a manual sweep. **Simulate delivery now** exercises a single job without waiting.

Mail stays inside the workspace. The demo keeps 100 recent activity entries and a bounded outbox. For real delivery I would use a separate outbox table, a provider idempotency key, retry limits and a reconciliation job. A full audit trail would need separate retention and access controls. A single row serializes writes within an office, which would become a bottleneck in a large practice.

## Optional Stripe sandbox

The public site leaves the webhook disabled. To exercise it locally, set `STRIPE_WEBHOOK_SECRET` from a test endpoint, restart Next.js and forward Stripe test subscription events to `/api/stripe`. The SDK checks the signature on the unmodified body. Live events are rejected. No checkout or payment credentials are required by the demo.

The optional receiver records a minimal projection in separate tables. Unique event IDs prevent duplicate work. Older updates are ignored and cancellation is terminal for a subscription ID. Equal-second nonterminal changes keep the first observation. A real billing service should reconcile ties with Stripe before deciding access. Nothing in this demo grants paid access.

## Deploy and recover

1. Provision an isolated database. Apply [the workspace schema](../db/001.sql) and [sandbox tables](../db/002.sql) using `npm run migrate` as the migration owner. Use a separate application role with table read and write privileges.
2. Set sensitive production variables `DATABASE_URL` and `CRON_SECRET` in Vercel. Keep them out of preview builds. Leave the Stripe variable unset for the public demo.
3. Check [CI](../.github/workflows/verify.yml) on the intended Git revision. Deploy that revision with the Next.js preset. [Vercel's schedule](../vercel.json) calls the jobs route with the bearer secret. A missing or incorrect secret returns 401.
4. Open a fresh browser. Submit the last Alder Coffee document, verify cancellation, approve, reload and reset. If this fails, promote the last verified deployment. Both migrations are additive. Check schema compatibility before any future rollback.

The lab uses fictional records throughout. Its results demonstrate correctness on these scenarios and make no claim about time or money saved by a client.
