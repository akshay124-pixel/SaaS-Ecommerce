/**
 * Consistent error contract shared by services, server actions and route handlers.
 * Messages on AppError are safe to show to end users; anything else is logged and masked.
 */
export type ErrorCode =
  | "BAD_REQUEST"
  | "VALIDATION"
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "RATE_LIMITED"
  | "LIMIT_EXCEEDED"
  | "OUT_OF_STOCK"
  | "STORE_UNAVAILABLE"
  | "INTERNAL";

const STATUS: Record<ErrorCode, number> = {
  BAD_REQUEST: 400,
  VALIDATION: 422,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  RATE_LIMITED: 429,
  LIMIT_EXCEEDED: 402,
  OUT_OF_STOCK: 409,
  STORE_UNAVAILABLE: 423,
  INTERNAL: 500,
};

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly fields?: Record<string, string>;
  constructor(code: ErrorCode, message: string, fields?: Record<string, string>) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.status = STATUS[code];
    this.fields = fields;
  }
}

export const notFound = (what = "Resource") => new AppError("NOT_FOUND", `${what} not found`);
export const forbidden = (msg = "You do not have permission to perform this action") =>
  new AppError("FORBIDDEN", msg);

export type ActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; error: { code: ErrorCode; message: string; fields?: Record<string, string> } };

export function toErrorPayload(err: unknown): {
  code: ErrorCode;
  message: string;
  fields?: Record<string, string>;
  status: number;
} {
  if (err instanceof AppError) {
    return { code: err.code, message: err.message, fields: err.fields, status: err.status };
  }
  if (isZodLike(err)) {
    const fields: Record<string, string> = {};
    for (const issue of err.issues) {
      const key = issue.path.join(".") || "_";
      if (!fields[key]) fields[key] = issue.message;
    }
    return { code: "VALIDATION", message: "Please check the highlighted fields", fields, status: 422 };
  }
  if (isMongoDuplicate(err)) {
    return { code: "CONFLICT", message: "A record with these details already exists", status: 409 };
  }
  console.error("[unhandled]", err);
  return { code: "INTERNAL", message: "Something went wrong. Please try again.", status: 500 };
}

function isZodLike(err: unknown): err is { issues: { path: PropertyKey[]; message: string }[] } {
  return typeof err === "object" && err !== null && Array.isArray((err as { issues?: unknown }).issues);
}

export function isMongoDuplicate(err: unknown): boolean {
  return typeof err === "object" && err !== null && (err as { code?: number }).code === 11000;
}

/** Wraps a server action body into the ActionResult contract. */
export async function runAction<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (err) {
    // Next.js control-flow errors (redirect / notFound) must propagate.
    if (isNextControlFlow(err)) throw err;
    const { status: _status, ...error } = toErrorPayload(err);
    return { ok: false, error };
  }
}

export function isNextControlFlow(err: unknown): boolean {
  const digest = (err as { digest?: unknown })?.digest;
  return (
    typeof digest === "string" &&
    (digest.startsWith("NEXT_REDIRECT") || digest.startsWith("NEXT_HTTP_ERROR_FALLBACK") || digest === "NEXT_NOT_FOUND")
  );
}
