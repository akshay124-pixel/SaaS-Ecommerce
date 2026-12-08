"use client";

import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import { createStoreSchema } from "@/features/stores/schemas";
import { BUSINESS_CATEGORIES } from "@/config/store";
import { slugify } from "@/lib/security/slug";
import { createStoreAction, checkSlugAction } from "@/server/actions/auth";
import { useAction } from "@/lib/ui/use-action";

type SlugState = { state: "idle" | "checking" | "ok" | "taken"; reason?: string };

export function CreateStoreForm({ defaultEmail }: { defaultEmail: string }) {
  const form = useForm({
    resolver: zodResolver(createStoreSchema),
    defaultValues: { name: "", slug: "", category: "fashion", email: defaultEmail, phone: "", country: "IN" as const, currency: "INR" as const, timezone: "Asia/Kolkata" as const },
  });
  const { run, pending, error } = useAction(createStoreAction, { silent: true });
  const [slugTouched, setSlugTouched] = useState(false);
  const [slug, setSlug] = useState<SlugState>({ state: "idle" });
  const name = form.watch("name");
  const value = form.watch("slug");
  const seq = useRef(0);
  const e = form.formState.errors;

  // Suggest a URL from the business name until the merchant edits it.
  useEffect(() => {
    if (!slugTouched) form.setValue("slug", slugify(name).slice(0, 40), { shouldValidate: false });
  }, [name, slugTouched, form]);

  // Live availability check (debounced; the server re-checks on submit).
  useEffect(() => {
    const id = ++seq.current;
    if (value.length < 3) return;
    const t = setTimeout(async () => {
      setSlug({ state: "checking" });
      const res = await checkSlugAction(value);
      if (id !== seq.current) return;
      if (res.ok) setSlug(res.data.available ? { state: "ok" } : { state: "taken", reason: res.data.reason });
      else setSlug({ state: "idle" });
    }, 350);
    return () => clearTimeout(t);
  }, [value]);

  const slugHint =
    value.length < 3 ? "Your store's web address. You can connect your own domain later." : slug.state === "checking" ? "Checking availability…" : slug.state === "ok" ? "Available" : slug.state === "taken" ? (slug.reason ?? "Already taken") : "Your store's web address.";

  return (
    <form
      noValidate
      className="space-y-5"
      onSubmit={form.handleSubmit(async (v) => {
        const res = await run(v);
        if (!res.ok && res.error.fields) for (const [k, m] of Object.entries(res.error.fields)) form.setError(k as never, { message: m });
      })}
    >
      {error && !Object.keys(e).length ? <Alert tone="danger">{error}</Alert> : null}
      <Field label="Business name" htmlFor="name" error={e.name?.message} required>
        <Input id="name" autoFocus maxLength={80} aria-invalid={!!e.name} {...form.register("name")} />
      </Field>
      <Field label="Store URL" htmlFor="slug" error={e.slug?.message ?? (slug.state === "taken" ? slugHint : undefined)} hint={slugHint} required>
        <div className="flex items-stretch overflow-hidden rounded-lg border border-border-strong focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/20">
          <span className="flex items-center bg-surface-2 px-3 text-sm text-fg-muted">/store/</span>
          <input
            id="slug"
            className="h-9 min-w-0 flex-1 bg-surface px-3 text-sm outline-none"
            maxLength={40}
            aria-invalid={!!e.slug || slug.state === "taken"}
            {...form.register("slug", { onChange: () => setSlugTouched(true) })}
          />
          <span className="flex w-9 items-center justify-center" aria-hidden>
            {slug.state === "checking" ? <Loader2 className="size-4 animate-spin text-fg-subtle" /> : slug.state === "ok" && value.length >= 3 ? <CheckCircle2 className="size-4 text-success" /> : slug.state === "taken" ? <XCircle className="size-4 text-danger" /> : null}
          </span>
        </div>
      </Field>
      <Field label="What do you sell?" htmlFor="category" error={e.category?.message} required>
        <Select id="category" {...form.register("category")}>
          {BUSINESS_CATEGORIES.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </Select>
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Store email" htmlFor="email" error={e.email?.message} hint="Customers can contact you here." required>
          <Input id="email" type="email" autoComplete="email" aria-invalid={!!e.email} {...form.register("email")} />
        </Field>
        <Field label="Store phone" htmlFor="phone" error={e.phone?.message} required>
          <Input id="phone" type="tel" autoComplete="tel" placeholder="98765 43210" aria-invalid={!!e.phone} {...form.register("phone")} />
        </Field>
      </div>
      <p className="text-sm text-fg-muted">Your store starts on a free trial. It stays private until you publish it.</p>
      <Button type="submit" size="lg" className="w-full" loading={pending} disabled={slug.state === "taken"}>
        Create store
      </Button>
    </form>
  );
}
