"use client";

import { useCallback, useState, useTransition } from "react";
import { toast } from "sonner";
import type { ActionResult } from "@/lib/errors";

type Options<T> = { success?: string | ((data: T) => string | null); onSuccess?: (data: T) => void; onError?: (message: string) => void; silent?: boolean };

/**
 * Calls a server action that returns ActionResult, tracks pending state, exposes field errors
 * for forms and reports outcomes with toasts. Actions themselves enforce auth & validation.
 */
export function useAction<A extends unknown[], T>(action: (...args: A) => Promise<ActionResult<T>>, opts: Options<T> = {}) {
  const [pending, startTransition] = useTransition();
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(
    (...args: A) =>
      new Promise<ActionResult<T>>((resolve) => {
        startTransition(async () => {
          let res: ActionResult<T>;
          try {
            res = await action(...args);
          } catch (e) {
            // Redirects from actions propagate as thrown control flow; let Next handle them.
            if (e && typeof e === "object" && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_")) throw e;
            res = { ok: false, error: { code: "INTERNAL", message: "Something went wrong. Please try again." } };
          }
          if (res.ok) {
            setFieldErrors({});
            setError(null);
            const msg = typeof opts.success === "function" ? opts.success(res.data) : opts.success;
            if (msg) toast.success(msg);
            opts.onSuccess?.(res.data);
          } else {
            setFieldErrors(res.error.fields ?? {});
            setError(res.error.message);
            if (!opts.silent) toast.error(res.error.message);
            opts.onError?.(res.error.message);
          }
          resolve(res);
        });
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [action],
  );

  return { run, pending, fieldErrors, error, setFieldErrors };
}
