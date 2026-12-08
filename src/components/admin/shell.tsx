"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CreditCard, FileClock, LayoutDashboard, LifeBuoy, Palette, Settings, Store, Users, Layers, LogOut } from "lucide-react";
import { LogoMark } from "@/components/platform/logo";
import { cn } from "@/lib/ui/cn";
import { logoutAction } from "@/server/actions/auth";

const NAV = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard, exact: true },
  { href: "/admin/stores", label: "Stores", icon: Store },
  { href: "/admin/merchants", label: "Merchants", icon: Users },
  { href: "/admin/billing", label: "Billing", icon: CreditCard },
  { href: "/admin/plans", label: "Plans", icon: Layers },
  { href: "/admin/themes", label: "Themes", icon: Palette },
  { href: "/admin/support", label: "Support", icon: LifeBuoy },
  { href: "/admin/audit", label: "Audit log", icon: FileClock },
  { href: "/admin/settings", label: "Platform settings", icon: Settings },
];

export function AdminShell({ user, children }: { user: { name: string; email: string }; children: React.ReactNode }) {
  const path = usePathname();
  return (
    <div className="flex min-h-dvh bg-bg">
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-border bg-surface md:flex" aria-label="Admin navigation">
        <div className="flex items-center gap-2 px-5 py-4">
          <LogoMark className="size-6" />
          <span className="font-semibold">Platform admin</span>
        </div>
        <nav className="flex-1 space-y-0.5 px-3">
          {NAV.map((n) => {
            const active = n.exact ? path === n.href : path.startsWith(n.href);
            return (
              <Link key={n.href} href={n.href} aria-current={active ? "page" : undefined} className={cn("flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm", active ? "bg-brand-soft font-medium text-brand" : "text-fg-muted hover:bg-surface-2 hover:text-fg")}>
                <n.icon className="size-4" aria-hidden /> {n.label}
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-border p-4 text-xs">
          <p className="truncate font-medium">{user.name}</p>
          <p className="truncate text-fg-muted">{user.email}</p>
          <form action={logoutAction} className="mt-2">
            <button type="submit" className="inline-flex items-center gap-1.5 text-fg-muted hover:text-fg">
              <LogOut className="size-3.5" aria-hidden /> Sign out
            </button>
          </form>
        </div>
      </aside>
      <div className="min-w-0 flex-1">
        <nav className="flex gap-1 overflow-x-auto border-b border-border bg-surface px-3 py-2 md:hidden" aria-label="Admin navigation">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className="rounded-md px-2.5 py-1 text-sm whitespace-nowrap text-fg-muted">
              {n.label}
            </Link>
          ))}
        </nav>
        <main id="main" className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
