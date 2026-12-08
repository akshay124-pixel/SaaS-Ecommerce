import { describe, it, expect, vi, afterEach } from "vitest";

async function load(secret: string | undefined) {
  vi.resetModules();
  if (secret === undefined) delete process.env.CRON_SECRET;
  else process.env.CRON_SECRET = secret;
  return (await import("@/lib/security/cron")).cronAuthorized;
}
const req = (auth?: string) => new Request("http://x/api/cron/notifications", { headers: auth ? { authorization: auth } : {} });
const original = process.env.CRON_SECRET;
afterEach(() => {
  if (original === undefined) delete process.env.CRON_SECRET;
  else process.env.CRON_SECRET = original;
  vi.resetModules();
});

describe("cron endpoint authorization", () => {
  it("fails closed when CRON_SECRET is missing or too short", async () => {
    expect((await load(undefined))(req("Bearer anything"))).toMatchObject({ ok: false, status: 503 });
    expect((await load("short"))(req("Bearer short"))).toMatchObject({ ok: false, status: 503 });
  });
  it("rejects missing, wrong and differently-sized tokens", async () => {
    const auth = await load("s3cret-value-for-cron-jobs");
    expect(auth(req())).toMatchObject({ ok: false, status: 401 });
    expect(auth(req("Bearer s3cret-value-for-cron-jobX"))).toMatchObject({ ok: false, status: 401 });
    expect(auth(req("Bearer s3cret"))).toMatchObject({ ok: false, status: 401 });
    expect(auth(req("s3cret-value-for-cron-jobs"))).toMatchObject({ ok: false, status: 401 });
  });
  it("accepts the exact bearer token", async () => {
    expect((await load("s3cret-value-for-cron-jobs"))(req("Bearer s3cret-value-for-cron-jobs"))).toEqual({ ok: true });
  });
});
