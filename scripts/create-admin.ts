/**
 * Creates or promotes a platform Super Admin. Usage:
 *   npm run admin:create -- --email you@company.com --name "Your Name"
 * A strong random password is generated and printed once, unless the user already exists
 * (then the account is only promoted and its password is unchanged).
 */
import "./_bootstrap";
import { arg, dbHost } from "./_bootstrap";
import mongoose from "mongoose";

async function main() {
  const email = arg("email")?.trim().toLowerCase();
  const name = arg("name") ?? "Platform Admin";
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Pass --email you@company.com");
  const { connectDb } = await import("@/lib/db/connect");
  const { User } = await import("@/models");
  const { hashPassword, randomToken } = await import("@/lib/auth/password");
  const { ensureDefaultPlans } = await import("@/server/services/entitlement.service");
  await connectDb();
  await ensureDefaultPlans();
  const existing = await User.findOne({ email }).lean();
  if (existing) {
    await User.updateOne({ _id: existing._id }, { $set: { platformRole: "SUPER_ADMIN", status: "ACTIVE" } });
    console.log(`Promoted ${email} to Super Admin on ${dbHost()}. Password unchanged.`);
  } else {
    const password = randomToken(15);
    await User.create({ email, name, passwordHash: await hashPassword(password), platformRole: "SUPER_ADMIN", emailVerifiedAt: new Date() });
    console.log(`Created Super Admin on ${dbHost()}\n  email:    ${email}\n  password: ${password}\nStore it in a password manager now; it will not be shown again.`);
  }
  await mongoose.disconnect();
}
main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
