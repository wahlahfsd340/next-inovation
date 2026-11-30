// Usage: npm run seed   (safe to re-run: existing slugs are skipped; add --force to overwrite pages/services/FAQs)
import mongoose from "mongoose";
import { env } from "../src/env";
import { seedIfEmpty } from "../src/seed";

async function run() {
  await mongoose.connect(env.MONGODB_URI);
  await seedIfEmpty({ force: process.argv.includes("--force") });
}
run().catch((e) => { console.error((e as Error).message); process.exitCode = 1; }).finally(() => mongoose.disconnect());
