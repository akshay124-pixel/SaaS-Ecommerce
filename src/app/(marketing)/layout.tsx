import Link from "next/link";
import { Logo } from "@/components/platform/logo";
import { ThemeToggle } from "@/components/platform/theme-toggle";
import { Button } from "@/components/ui/button";
import { getCurrentUser } from "@/server/auth/session";

const NAV = [
  { href: "/features", label: "Features" },
  { href: "/themes", label: "Themes" },
  { href: "/pricing", label: "Pricing" },
  { href: "/contact", label: "Contact" },
];

export default async function MarketingLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser().catch(() => null);
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-surface focus:px-3 focus:py-2">
        Skip to content
      </a>
      <header className="sticky top-0 z-40 border-b border-border/70 bg-bg/85 backdrop-blur">
        <div className="container-app flex h-16 items-center justify-between gap-4">
          <Logo />
          <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} className="rounded-lg px-3 py-2 text-sm font-medium text-fg-muted hover:bg-surface-2 hover:text-fg">
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            {user ? (
              <Button asChild size="sm">
                <Link href={user.isSuperAdmin ? "/admin" : "/merchant"}>Open dashboard</Link>
              </Button>
            ) : (
              <>
                <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
                  <Link href="/login">Sign in</Link>
                </Button>
                <Button asChild size="sm">
                  <Link href="/register">Start free trial</Link>
                </Button>
              </>
            )}
          </div>
        </div>
        <nav aria-label="Main mobile" className="container-app flex gap-1 overflow-x-auto pb-2 md:hidden">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className="shrink-0 rounded-lg px-3 py-1.5 text-sm text-fg-muted hover:bg-surface-2">
              {n.label}
            </Link>
          ))}
        </nav>
      </header>
      <main id="main" className="flex-1">
        {children}
      </main>
      <footer className="border-t border-border bg-surface">
        <div className="container-app grid gap-8 py-12 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-3">
            <Logo />
            <p className="max-w-xs text-sm text-fg-muted">The operating system for independent online stores in India.</p>
          </div>
          <FooterCol title="Product" links={[["/features", "Features"], ["/themes", "Themes"], ["/pricing", "Pricing"]]} />
          <FooterCol title="Company" links={[["/contact", "Contact"], ["/login", "Merchant sign in"], ["/register", "Create a store"]]} />
          <FooterCol title="Legal" links={[["/legal/terms", "Terms of service"], ["/legal/privacy", "Privacy policy"]]} />
        </div>
        <div className="container-app border-t border-border py-5 text-xs text-fg-subtle">© {new Date().getFullYear()} CommerceOS</div>
      </footer>
    </div>
  );
}

function FooterCol({ title, links }: { title: string; links: [string, string][] }) {
  return (
    <div>
      <h3 className="text-sm font-semibold text-fg">{title}</h3>
      <ul className="mt-3 space-y-2">
        {links.map(([href, label]) => (
          <li key={href}>
            <Link href={href} className="text-sm text-fg-muted hover:text-fg">
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
