import Link from "next/link";
import Image from "next/image";
import { cn } from "@/lib/ui/cn";

export function LogoMark({ className }: { className?: string }) {
  return (
    <Image src="/brand/start-now.svg" alt="" width={32} height={32} unoptimized className={cn("size-7 shrink-0", className)} />
  );
}

export function Logo({ href = "/", className }: { href?: string; className?: string }) {
  return (
    <Link href={href} className={cn("inline-flex items-center gap-2 font-display text-[19px] leading-none font-extrabold tracking-tight whitespace-nowrap text-fg", className)} aria-label="Start Now home">
      <LogoMark />
      <span>Start Now</span>
    </Link>
  );
}
