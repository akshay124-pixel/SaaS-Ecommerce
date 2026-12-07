/**
 * Local development database: a single-node MongoDB *replica set* (transactions need one),
 * persisted under .data/mongo. Uses mongodb-memory-server's managed binary so no Docker or
 * system MongoDB install is required. Production must use a real managed replica set (Atlas).
 */
import fs from "node:fs";
import path from "node:path";
import { MongoMemoryReplSet } from "mongodb-memory-server";

const PORT = Number(process.env.DEV_DB_PORT ?? 27027);
const dbPath = path.resolve(process.env.DEV_DB_PATH ?? ".data/mongo-rs");
fs.mkdirSync(dbPath, { recursive: true });

async function main() {
  const rs = await MongoMemoryReplSet.create({
    replSet: { name: "rs0", count: 1, storageEngine: "wiredTiger" },
    instanceOpts: [{ port: PORT, dbPath, storageEngine: "wiredTiger" }],
  });
  const uri = `mongodb://127.0.0.1:${PORT}/commerceos?replicaSet=rs0`;
  console.log(`\n  CommerceOS dev database running (data persisted in ${path.relative(process.cwd(), dbPath)})\n  MONGODB_URI=${uri}\n\n  Press Ctrl+C to stop.\n`);
  const stop = async () => {
    await rs.stop({ doCleanup: false, force: false });
    process.exit(0);
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
