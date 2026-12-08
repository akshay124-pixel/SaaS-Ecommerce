import { NextResponse, type NextRequest } from "next/server";
import { Types } from "mongoose";
import { connectDb } from "@/lib/db/connect";
import { Store } from "@/models/platform";
import { verifyPreviewToken } from "@/server/services/site.service";
import { previewCookieName } from "@/lib/tenancy/preview";
import { env } from "@/lib/env";

/**
 * Enters or exits draft preview for one store.
 *   GET /api/preview?store=<id>&t=<signed token>&path=/pages/about
 *   GET /api/preview?exit=1&store=<id>&to=/store/<slug>
 * The token is store-scoped and expires (24h). Preview runs on the platform host
 * (/store/<slug>), so the cookie is first-party there; custom domains never see it.
 */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const storeId = sp.get("store") ?? "";
  if (!Types.ObjectId.isValid(storeId)) return new NextResponse("Not found", { status: 404 });
  const secure = env.APP_URL.startsWith("https://");
  const name = previewCookieName(storeId);

  if (sp.get("exit")) {
    const to = sp.get("to") ?? "/";
    const res = NextResponse.redirect(new URL(to.startsWith("/") && !to.startsWith("//") ? to : "/", env.APP_URL));
    res.cookies.set(name, "", { path: "/", maxAge: 0, httpOnly: true, sameSite: "lax", secure });
    return res;
  }

  const token = sp.get("t") ?? "";
  if (!verifyPreviewToken(token, storeId)) return new NextResponse("This preview link is invalid or has expired.", { status: 403 });
  await connectDb();
  const store = await Store.findById(storeId).select("slug").lean();
  if (!store) return new NextResponse("Not found", { status: 404 });
  const path = sp.get("path") ?? "";
  const safePath = /^\/[a-zA-Z0-9/_\-.%?=&]*$/.test(path) && !path.startsWith("//") ? path : "";
  const res = NextResponse.redirect(new URL(`/store/${store.slug}${safePath}`, env.APP_URL));
  const exp = Number(token.split(".")[1]);
  res.cookies.set(name, token, { path: "/", httpOnly: true, sameSite: "lax", secure, maxAge: Math.max(60, exp - Math.floor(Date.now() / 1000)) });
  res.headers.set("Cache-Control", "no-store");
  res.headers.set("Referrer-Policy", "no-referrer");
  return res;
}
