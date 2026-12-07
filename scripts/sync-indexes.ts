import "./_bootstrap";
import mongoose from "mongoose";
import { dbHost } from "./_bootstrap";

async function main() {
  const { connectDb } = await import("@/lib/db/connect");
  const models = await import("@/models");
  await connectDb();
  console.log(`Syncing indexes on ${dbHost()} …`);
  for (const [name, m] of Object.entries(models)) {
    if (typeof m === "function" && "syncIndexes" in m) {
      await (m as typeof mongoose.Model).syncIndexes();
      console.log(`  ✓ ${name}`);
    }
  }
  await mongoose.disconnect();
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
