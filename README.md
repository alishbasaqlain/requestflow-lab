# RequestFlow Lab

**[Open the live desk](https://requestflow-lab.vercel.app/)** · [Phone view](docs/phone.png) · [Architecture](docs/architecture.md) · [Test runs](https://github.com/alishbasaqlain/requestflow-lab/actions/workflows/verify.yml)

A bookkeeper schedules an email asking for a merchant statement. A minute later the client submits it. Does the email still go out?

This is a standalone full-stack demo for that moment. It uses **React, Next.js, TypeScript and PostgreSQL**. The hosted version runs on Vercel with a separate Neon database. Each new browser gets seven fictional clients. There's no signup, file upload or external email.

[![The December desk with 13 of 19 files received and one reminder queued for Alder Coffee](docs/desk.png)](https://requestflow-lab.vercel.app/)

## Try both sides

1. Open **Alder Coffee**. Choose **Preview email** to see exactly what the bookkeeper is about to ask for. Pick **Open request** to go back.
2. Choose **Try client view → Submit sample → Return to desk**. The received count moves from 13 to 14. The reminder is cancelled while the statement still needs review.
3. Choose **Approve** and refresh. The decision persists. **Activity** shows the order of events. **Reset demo** restores the starting state.

For a partial delivery, select **Brass Bicycle Co.** and queue a reminder. Submit just the business chequing sample. The new email should ask for payroll and supplier invoices only.

## The decision that matters

I separated receipt from approval. A bookkeeper might wait a day to review a statement, but the client should stop receiving requests for it as soon as it's in. Returning it for replacement opens a new task. The bookkeeper decides whether to queue another reminder.

| Question | Implementation | Evidence |
| --- | --- | --- |
| Can two reviewers save opposite decisions? | [Workspace lock and revision check](lib/store.ts) | [Concurrent updates](tests/store.test.ts) |
| Can a client approve its own file? | [Role and state checks](lib/desk.ts) | [Invalid transitions](tests/desk.test.ts) |
| Does the browser show what the server saved? | [Staff desk](app/page.tsx) and [client checklist](app/checklist.tsx) | [Desktop and mobile flows](e2e/desk.spec.ts) |
| What if a subscription event arrives twice? | [Optional Stripe sandbox receiver](lib/billing.ts) | [Signed fixtures and replay tests](tests/billing.test.ts) |

## Run locally

Use Node 24 and an empty PostgreSQL 17 database. In a POSIX shell with local PostgreSQL tools installed, run the following from this directory. Replace the connection string if your database needs credentials.

```sh
npm ci
createdb requestflow_lab
export DATABASE_URL=postgresql://localhost/requestflow_lab
npm run migrate
npm run dev
```

Open [localhost:3000](http://localhost:3000). The migration script and worker read exported environment variables. Never put a database password in source control.

### Verify a release

The database suite writes synthetic rows and processes due jobs. Use a **separate disposable database**.

```sh
createdb requestflow_check
export DATABASE_URL=postgresql://localhost/requestflow_check
npm run migrate
TEST_DATABASE=isolated npm test
npm run check
npm run build
npx playwright install chromium
npm run e2e
```

Set `CHROME_BIN` to use an installed Chrome executable instead. GitHub Actions runs the migrations twice and checks a production build with a temporary Postgres service. Without `TEST_DATABASE=isolated`, database tests skip.

[Deployment and design notes](docs/architecture.md) cover session expiry, the reminder worker, Stripe test events, failure recovery and the limits of the demo.
