import Link from "next/link";
import { cn } from "@/lib/ui/cn";
import { SignOutButton } from "./commerce";

const NAV = [
  { href: "/account", label: "Overview" },
  { href: "/account/orders", label: "Orders" },
  { href: "/account/addresses", label: "Addresses" },
  { href: "/wishlist", label: "Wishlist" },
];

export function AccountShell({ base, active, title, name, children }: { base: string; active: string; title: string; name: string; children: React.ReactNode }) {
  return (
    <div className="sf-container py-10 @3xl:py-14">
      <p className="text-[0.9em] opacity-65">Hello, {name}</p>
      <h1 className="mb-8 font-sf-heading text-[2em] leading-tight">{title}</h1>
      <div className="grid gap-10 @3xl:grid-cols-[200px_1fr]">
        <nav aria-label="Account" className="flex gap-1 overflow-x-auto sf-scrollbar-none @3xl:flex-col">
          {NAV.map((n) => (
            <Link key={n.href} href={`${base}${n.href}`} aria-current={active === n.href ? "page" : undefined} className={cn("shrink-0 rounded-[var(--sf-radius)] px-3 py-2 text-[0.93em]", active === n.href ? "bg-sf-text/8 font-medium" : "opacity-75 hover:opacity-100")}>
              {n.label}
            </Link>
          ))}
          <SignOutButton base={base} className="shrink-0 rounded-[var(--sf-radius)] px-3 py-2 text-left text-[0.93em] opacity-75 hover:opacity-100" />
        </nav>
        <div className="min-w-0">{children}</div>
      </div>
    </div>
  );
}

export function AuthCard({ title, subtitle, children, footer }: { title: string; subtitle?: string; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <div className="sf-container py-12 @3xl:py-20">
      <div className="mx-auto w-full max-w-sm">
        <h1 className="font-sf-heading text-[1.9em] leading-tight">{title}</h1>
        {subtitle ? <p className="mt-1.5 mb-6 opacity-70">{subtitle}</p> : <div className="mb-6" />}
        {children}
        {footer ? <div className="mt-6 text-center text-[0.9em]">{footer}</div> : null}
      </div>
    </div>
  );
}
