"use client";

import Link from "next/link";
import { useState } from "react";
import { useForm, type FieldValues, type Path, type UseFormSetError } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Checkbox } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import { loginSchema, registerSchema, forgotSchema, resetSchema } from "@/features/auth/schemas";
import { loginAction, registerAction, forgotPasswordAction, resetPasswordAction } from "@/server/actions/auth";
import { useAction } from "@/lib/ui/use-action";
import type { ActionResult } from "@/lib/errors";

function applyFieldErrors<T extends FieldValues>(res: ActionResult<unknown>, setError: UseFormSetError<T>) {
  if (!res.ok && res.error.fields) for (const [k, v] of Object.entries(res.error.fields)) setError(k as Path<T>, { message: v });
}

export function PasswordInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input type={show ? "text" : "password"} className="pr-10" {...props} />
      <button type="button" onClick={() => setShow((s) => !s)} className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-fg-subtle hover:text-fg" aria-label={show ? "Hide password" : "Show password"}>
        {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}

export function LoginForm({ next }: { next: string | null }) {
  const form = useForm({ resolver: zodResolver(loginSchema), defaultValues: { email: "", password: "" } });
  const { run, pending, error } = useAction(loginAction, { silent: true });
  const e = form.formState.errors;
  return (
    <form noValidate className="space-y-4" onSubmit={form.handleSubmit(async (v) => applyFieldErrors(await run(v, next), form.setError))}>
      {error ? <Alert tone="danger">{error}</Alert> : null}
      <Field label="Email" htmlFor="email" error={e.email?.message}>
        <Input id="email" type="email" autoComplete="email" autoFocus aria-invalid={!!e.email} {...form.register("email")} />
      </Field>
      <Field label="Password" htmlFor="password" error={e.password?.message} aside={<Link href="/forgot-password" className="text-sm text-brand hover:underline">Forgot password?</Link>}>
        <PasswordInput id="password" autoComplete="current-password" aria-invalid={!!e.password} {...form.register("password")} />
      </Field>
      <Button type="submit" className="w-full" size="lg" loading={pending}>
        Sign in
      </Button>
    </form>
  );
}

export function RegisterForm({ next = null }: { next?: string | null }) {
  const form = useForm({ resolver: zodResolver(registerSchema), defaultValues: { name: "", email: "", password: "", acceptTerms: false as unknown as true } });
  const { run, pending, error } = useAction(registerAction, { silent: true });
  const e = form.formState.errors;
  return (
    <form noValidate className="space-y-4" onSubmit={form.handleSubmit(async (v) => applyFieldErrors(await run(v, next), form.setError))}>
      {error && !Object.keys(e).length ? <Alert tone="danger">{error}</Alert> : null}
      <Field label="Your name" htmlFor="name" error={e.name?.message}>
        <Input id="name" autoComplete="name" autoFocus aria-invalid={!!e.name} {...form.register("name")} />
      </Field>
      <Field label="Work email" htmlFor="email" error={e.email?.message}>
        <Input id="email" type="email" autoComplete="email" aria-invalid={!!e.email} {...form.register("email")} />
      </Field>
      <Field label="Password" htmlFor="password" error={e.password?.message} hint="At least 8 characters, with a letter and a number.">
        <PasswordInput id="password" autoComplete="new-password" aria-invalid={!!e.password} {...form.register("password")} />
      </Field>
      <div>
        <Checkbox
          {...form.register("acceptTerms")}
          label={
            <span className="font-normal text-fg-muted">
              I agree to the{" "}
              <Link href="/legal/terms" className="text-brand hover:underline" target="_blank">
                terms of service
              </Link>{" "}
              and{" "}
              <Link href="/legal/privacy" className="text-brand hover:underline" target="_blank">
                privacy policy
              </Link>
            </span>
          }
        />
        {e.acceptTerms ? <p className="mt-1 text-[13px] text-danger">{e.acceptTerms.message}</p> : null}
      </div>
      <Button type="submit" className="w-full" size="lg" loading={pending}>
        Create account
      </Button>
    </form>
  );
}

export function ForgotForm() {
  const form = useForm({ resolver: zodResolver(forgotSchema), defaultValues: { email: "" } });
  const [sent, setSent] = useState(false);
  const { run, pending } = useAction(forgotPasswordAction, { onSuccess: () => setSent(true) });
  if (sent) return <Alert tone="success" title="Check your email">If an account exists for that address, we have sent a link to reset your password. The link expires in one hour.</Alert>;
  return (
    <form noValidate className="space-y-4" onSubmit={form.handleSubmit((v) => run(v))}>
      <Field label="Email" htmlFor="email" error={form.formState.errors.email?.message}>
        <Input id="email" type="email" autoComplete="email" autoFocus {...form.register("email")} />
      </Field>
      <Button type="submit" className="w-full" size="lg" loading={pending}>
        Send reset link
      </Button>
    </form>
  );
}

export function ResetForm({ token }: { token: string }) {
  const form = useForm({ resolver: zodResolver(resetSchema), defaultValues: { token, password: "" } });
  const { run, pending, error } = useAction(resetPasswordAction, { silent: true });
  return (
    <form noValidate className="space-y-4" onSubmit={form.handleSubmit(async (v) => applyFieldErrors(await run(v), form.setError))}>
      {error ? <Alert tone="danger">{error}</Alert> : null}
      <Field label="New password" htmlFor="password" error={form.formState.errors.password?.message} hint="At least 8 characters, with a letter and a number.">
        <PasswordInput id="password" autoComplete="new-password" autoFocus {...form.register("password")} />
      </Field>
      <Button type="submit" className="w-full" size="lg" loading={pending}>
        Set new password
      </Button>
    </form>
  );
}
