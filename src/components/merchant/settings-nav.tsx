"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/ui/cn";

const ITEMS = [
  { href: "", label: "General" },
  { href: "/branding", label: "Branding" },
  { href: "/shipping", label: "Shipping" },
  { href: "/payments", label: "Payments" },
  { href: "/checkout", label: "Checkout & orders" },
  { href: "/seo", label: "SEO & social" },
];

export function SettingsNav({ base }: { base: string }) {
  const path = usePathname();
  return (
    <nav aria-label="Settings sections" className="flex gap-1 overflow-x-auto lg:flex-col">
      {ITEMS.map((i) => {
        const href = base + i.href;
        const active = path === href;
        return (
          <Link key={i.href} href={href} aria-current={active ? "page" : undefined} className={cn("rounded-lg px-3 py-2 text-sm whitespace-nowrap", active ? "bg-brand-soft font-medium text-brand" : "text-fg-muted hover:bg-surface-2 hover:text-fg")}>
            {i.label}
          </Link>
        );
      })}
    </nav>
  );
}
