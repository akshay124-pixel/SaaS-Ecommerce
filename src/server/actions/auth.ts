"use server";

import { redirect } from "next/navigation";
import { runAction, AppError } from "@/lib/errors";
import { safeRedirectPath } from "@/lib/security/url";
import { createPlatformSession, destroyPlatformSession, getCurrentUser, requestMeta, revokeUserSessions } from "@/server/auth/session";
import { registerMerchant, loginMerchant, requestPasswordReset, resetPassword, verifyEmail, sendVerificationEmail, changePassword } from "@/server/services/auth.service";
import { createStore, isSlugAvailable, rememberLastStore } from "@/server/services/store.service";
import { acceptInvitation } from "@/server/services/staff.service";
import { requireUser } from "@/server/context";
import { rateLimit } from "@/lib/security/rate-limit";

export async function registerAction(input: unknown, next: string | null = null) {
  const res = await runAction(async () => {
    const { ip } = await requestMeta();
    const { userId } = await registerMerchant(input, ip);
    await createPlatformSession(userId);
  });
  if (res.ok) redirect(safeRedirectPath(next, "/merchant/new"));
  return res;
}

export async function loginAction(input: unknown, next: string | null) {
  const res = await runAction(async () => {
    const { ip } = await requestMeta();
    const userId = await loginMerchant(input, ip);
    await createPlatformSession(userId);
  });
  if (res.ok) redirect(safeRedirectPath(next ?? "/merchant", "/merchant"));
  return res;
}

export async function logoutAction() {
  await destroyPlatformSession();
  redirect("/login");
}

export async function forgotPasswordAction(input: unknown) {
  return runAction(async () => {
    const { ip } = await requestMeta();
    await requestPasswordReset(input, ip);
  });
}

export async function resetPasswordAction(input: unknown) {
  const res = await runAction(async () => {
    const { ip } = await requestMeta();
    await resetPassword(input, ip);
  });
  if (res.ok) redirect("/login?reset=1");
  return res;
}

export async function verifyEmailAction(token: string) {
  return runAction(() => verifyEmail(String(token)));
}

export async function resendVerificationAction() {
  return runAction(async () => {
    const user = await requireUser();
    if (user.emailVerified) throw new AppError("BAD_REQUEST", "Your email is already verified");
    await rateLimit(`verify-resend:${user.id}`, 3, 3600);
    await sendVerificationEmail(user.id, user.email, user.name);
  });
}

export async function changePasswordAction(current: string, next: string) {
  return runAction(async () => {
    const user = await requireUser();
    await changePassword(user.id, String(current), String(next));
    await revokeUserSessions(user.id, true);
  });
}

export async function checkSlugAction(slug: string) {
  return runAction(async () => {
    await requireUser();
    const { ip } = await requestMeta();
    await rateLimit(`slug-check:${ip}`, 60, 60);
    return isSlugAvailable(String(slug).toLowerCase());
  });
}

export async function createStoreAction(input: unknown) {
  const res = await runAction(async () => {
    const user = await requireUser();
    await rateLimit(`create-store:${user.id}`, 5, 3600);
    const { storeId } = await createStore(user.id, input);
    await rememberLastStore(user.id, storeId);
    return { storeId };
  });
  if (res.ok) redirect(`/merchant/${res.data.storeId}/onboarding`);
  return res;
}

export async function acceptInviteAction(token: string) {
  const res = await runAction(async () => {
    const user = await requireUser();
    return acceptInvitation(user.id, String(token));
  });
  if (res.ok) redirect(`/merchant/${res.data.storeId}`);
  return res;
}

export async function whoAmI() {
  const u = await getCurrentUser();
  return u ? { name: u.name, email: u.email } : null;
}
