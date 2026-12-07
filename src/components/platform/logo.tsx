import Link from "next/link";
import { cn } from "@/lib/ui/cn";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-7", className)} aria-hidden>
      <rect width="32" height="32" rx="9" fill="var(--brand)" />
      <path d="M21.5 11.2a7 7 0 1 0 0 9.6" fill="none" stroke="var(--brand-fg)" strokeWidth="3" strokeLinecap="round" />
      <circle cx="21.6" cy="16" r="2" fill="var(--brand-fg)" />
    </svg>
  );
}

export function Logo({ href = "/", className }: { href?: string; className?: string }) {
  return (
    <Link href={href} className={cn("inline-flex items-center gap-2 font-display text-[17px] font-bold tracking-tight text-fg", className)} aria-label="CommerceOS home">
      <LogoMark />
      <span>CommerceOS</span>
    </Link>
  );
}
