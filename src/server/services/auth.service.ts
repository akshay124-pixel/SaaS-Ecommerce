import "server-only";
import { connectDb } from "@/lib/db/connect";
import { AppError, isMongoDuplicate } from "@/lib/errors";
import { env } from "@/lib/env";
import { hashPassword, randomToken, sha256, verifyPassword } from "@/lib/auth/password";
import { rateLimit } from "@/lib/security/rate-limit";
import { User, AuthToken, PlatformSettings, Session } from "@/models";
import { registerSchema, loginSchema, forgotSchema, resetSchema, passwordSchema } from "@/features/auth/schemas";
import { audit } from "@/server/audit";
import { enqueueEmail } from "./notification.service";

const LOCK_AFTER = 5;
const LOCK_MINUTES = 15;

export async function getPlatformSettings() {
  await connectDb();
  const s = await PlatformSettings.findOneAndUpdate({ key: "platform" }, { $setOnInsert: { key: "platform" } }, { upsert: true, returnDocument: "after" }).lean();
  // Existing installations may still have the original platform name saved.
  if (s?.brandName === "CommerceOS") s.brandName = "Start Now";
  return s!;
}

export async function registerMerchant(raw: unknown, ip: string) {
  const input = registerSchema.parse(raw);
  await connectDb();
  await rateLimit(`register:ip:${ip}`, 10, 3600);
  const settings = await getPlatformSettings();
  if (!settings.registrationOpen) throw new AppError("FORBIDDEN", "New registrations are temporarily closed");
  try {
    const user = await User.create({ name: input.name, email: input.email, passwordHash: await hashPassword(input.password) });
    await sendVerificationEmail(String(user._id), user.email, user.name);
    await audit({ category: "SECURITY", actorId: String(user._id), actorType: "MERCHANT", action: "auth.register", ip });
    return { userId: String(user._id) };
  } catch (err) {
    if (isMongoDuplicate(err)) throw new AppError("CONFLICT", "An account with this email already exists", { email: "An account with this email already exists" });
    throw err;
  }
}

export async function sendVerificationEmail(userId: string, email: string, name: string) {
  const token = randomToken();
  await AuthToken.create({ tokenHash: sha256(token), purpose: "VERIFY_EMAIL", userId, expiresAt: new Date(Date.now() + 48 * 3600_000) });
  await enqueueEmail({
    event: "merchant.verify_email",
    to: email,
    subject: "Verify your Start Now email",
    brand: { name: "Start Now" },
    title: `Welcome, ${name}`,
    paragraphs: ["Please confirm your email address to secure your account.", "This link expires in 48 hours."],
    cta: { label: "Verify email", url: `${env.APP_URL}/verify-email?token=${token}` },
  });
}

export async function verifyEmail(token: string) {
  await connectDb();
  const t = await AuthToken.findOneAndUpdate(
    { tokenHash: sha256(token), purpose: "VERIFY_EMAIL", usedAt: null, expiresAt: { $gt: new Date() } },
    { $set: { usedAt: new Date() } },
  );
  if (!t?.userId) throw new AppError("BAD_REQUEST", "This verification link is invalid or has expired");
  await User.updateOne({ _id: t.userId }, { $set: { emailVerifiedAt: new Date() } });
}

/** Returns the user id on success. Enforces rate limits and temporary lockout. */
export async function loginMerchant(raw: unknown, ip: string): Promise<string> {
  const input = loginSchema.parse(raw);
  await connectDb();
  await rateLimit(`login:ip:${ip}`, 30, 900);
  await rateLimit(`login:email:${sha256(input.email)}`, 10, 900);
  const user = await User.findOne({ email: input.email }).select("+passwordHash");
  const invalid = new AppError("UNAUTHENTICATED", "Incorrect email or password");
  if (user?.lockedUntil && user.lockedUntil > new Date()) {
    await audit({ category: "SECURITY", actorId: String(user._id), actorType: "ANONYMOUS", action: "auth.login_locked", ip });
    throw new AppError("RATE_LIMITED", "Too many failed attempts. Try again in a few minutes or reset your password.");
  }
  const ok = await verifyPassword(input.password, user?.passwordHash);
  if (!user || !ok) {
    if (user) {
      const fails = user.failedLogins + 1;
      await User.updateOne(
        { _id: user._id },
        { $set: { failedLogins: fails >= LOCK_AFTER ? 0 : fails, lockedUntil: fails >= LOCK_AFTER ? new Date(Date.now() + LOCK_MINUTES * 60_000) : null } },
      );
    }
    await audit({ category: "SECURITY", actorType: "ANONYMOUS", action: "auth.login_failed", metadata: { emailHash: sha256(input.email).slice(0, 16) }, ip });
    throw invalid;
  }
  if (user.status !== "ACTIVE") throw new AppError("FORBIDDEN", "This account has been suspended. Please contact support.");
  await User.updateOne({ _id: user._id }, { $set: { failedLogins: 0, lockedUntil: null, lastLoginAt: new Date() } });
  await audit({ category: "SECURITY", actorId: String(user._id), actorType: user.platformRole ? "PLATFORM_ADMIN" : "MERCHANT", action: "auth.login", ip });
  return String(user._id);
}

/** Always resolves (no account enumeration). */
export async function requestPasswordReset(raw: unknown, ip: string) {
  const { email } = forgotSchema.parse(raw);
  await connectDb();
  await rateLimit(`forgot:ip:${ip}`, 10, 3600);
  await rateLimit(`forgot:email:${sha256(email)}`, 3, 3600);
  const user = await User.findOne({ email, status: "ACTIVE" }).lean();
  if (!user) return;
  const token = randomToken();
  await AuthToken.create({ tokenHash: sha256(token), purpose: "RESET_PASSWORD", userId: user._id, expiresAt: new Date(Date.now() + 3600_000) });
  await enqueueEmail({
    event: "merchant.password_reset",
    to: user.email,
    subject: "Reset your Start Now password",
    brand: { name: "Start Now" },
    title: "Reset your password",
    paragraphs: ["We received a request to reset your password. This link expires in 1 hour.", "If you didn't request this, you can safely ignore this email."],
    cta: { label: "Choose a new password", url: `${env.APP_URL}/reset-password?token=${token}` },
  });
  await audit({ category: "SECURITY", actorId: String(user._id), actorType: "ANONYMOUS", action: "auth.password_reset_requested", ip });
}

export async function resetPassword(raw: unknown, ip: string) {
  const input = resetSchema.parse(raw);
  await connectDb();
  await rateLimit(`reset:ip:${ip}`, 20, 3600);
  const t = await AuthToken.findOneAndUpdate(
    { tokenHash: sha256(input.token), purpose: "RESET_PASSWORD", usedAt: null, expiresAt: { $gt: new Date() } },
    { $set: { usedAt: new Date() } },
  );
  if (!t?.userId) throw new AppError("BAD_REQUEST", "This reset link is invalid or has expired");
  await User.updateOne({ _id: t.userId }, { $set: { passwordHash: await hashPassword(input.password), failedLogins: 0, lockedUntil: null } });
  await Session.deleteMany({ userId: t.userId }); // revoke all sessions after reset
  await audit({ category: "SECURITY", actorId: String(t.userId), actorType: "MERCHANT", action: "auth.password_reset", ip });
}

export async function changePassword(userId: string, current: string, next: string) {
  const parsed = passwordSchema.safeParse(next);
  if (!parsed.success) throw new AppError("VALIDATION", parsed.error.issues[0].message, { next: parsed.error.issues[0].message });
  await connectDb();
  const user = await User.findById(userId).select("+passwordHash");
  if (!user || !(await verifyPassword(current, user.passwordHash))) throw new AppError("BAD_REQUEST", "Current password is incorrect", { current: "Current password is incorrect" });
  user.passwordHash = await hashPassword(parsed.data);
  await user.save();
  await audit({ category: "SECURITY", actorId: userId, actorType: "MERCHANT", action: "auth.password_changed" });
}
