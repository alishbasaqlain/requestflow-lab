import { sweep, pool } from "../lib/store";
sweep()
  .then((n) => console.log("Processed reminders", n))
  .catch(() => {
    console.error("Sweep failed");
    process.exitCode = 1;
  })
  .finally(() => pool.end());
