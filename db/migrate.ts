import { readFileSync } from "node:fs";
import { pool, transaction } from "../lib/store";
transaction(async (tx) => {
  await tx.query("SELECT pg_advisory_xact_lock(162048)");
  await tx.query(readFileSync("db/001.sql", "utf8"));
  await tx.query(readFileSync("db/002.sql", "utf8"));
})
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
