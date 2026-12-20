/**
 * Fire-and-forget dispatch right after the current request finishes.
 * Uses Next's `after()` when inside a request (keeps serverless functions alive),
 * otherwise just runs in the background. If either path fails, the cron sweeper
 * (/api/cron/dispatch) picks the run up again: the database row is the source of truth.
 */
export function dispatchSoon(runId: string) {
  const run = async () => {
    const [{ getDb }, { processRun }] = await Promise.all([import("@/db"), import("./runner")]);
    await processRun(await getDb(), runId);
  };
  const safe = () => run().catch((e) => console.error(`[dispatch] ${runId}`, e));
  import("next/server")
    .then(({ after }) => {
      try {
        after(safe);
      } catch {
        void safe(); // not in a request scope (scripts, tests)
      }
    })
    .catch(() => void safe());
}
