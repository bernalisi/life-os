import { createDb, migrateDb } from "../src/db/client";

// On Vercel the build runs migrations against Supabase. Without DATABASE_URL a production
// build fails (instead of migrating a throwaway embedded database); preview builds skip the
// step, so DATABASE_URL can stay Production-only and unmerged branches never touch the database.
if (process.env.VERCEL && !process.env.DATABASE_URL) {
  if (process.env.VERCEL_ENV === "production") {
    console.error("DATABASE_URL is not set: add the Supabase transaction pooler URL in Vercel → Settings → Environment Variables.");
    process.exit(1);
  }
  console.log("↷ no DATABASE_URL on this preview build: skipping migrations");
  process.exit(0);
}

const db = await createDb();
await migrateDb(db);
console.log("✓ migrations applied");
process.exit(0);
