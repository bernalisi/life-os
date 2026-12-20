import { createDb, migrateDb } from "../src/db/client";

// On Vercel the build runs migrations against Supabase; without DATABASE_URL it would
// silently migrate a throwaway embedded database, so fail the deploy instead.
if (process.env.VERCEL && !process.env.DATABASE_URL) {
  console.error("DATABASE_URL is not set: add the Supabase transaction pooler URL in Vercel → Settings → Environment Variables.");
  process.exit(1);
}

const db = await createDb();
await migrateDb(db);
console.log("✓ migrations applied");
process.exit(0);
