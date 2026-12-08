"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useTransition } from "react";
import { Dialog } from "radix-ui";
import {
  BarChart3,
  Bell,
  Boxes,
  ChevronsUpDown,
  ExternalLink,
  FolderTree,
  Globe,
  Home,
  Image as ImageIcon,
  LayoutTemplate,
  LifeBuoy,
  LogOut,
  Mail,
  Menu as MenuIcon,
  Package,
  Palette,
  Percent,
  Plus,
  Settings,
  ShoppingCart,
  Star,
  Store as StoreIcon,
  Users,
  X,
  Layers,
  FileText,
  UserCog,
  CreditCard,
} from "lucide-react";
import { cn } from "@/lib/ui/cn";
import { Menu, MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { ThemeToggle } from "@/components/platform/theme-toggle";
import { LogoMark } from "@/components/platform/logo";
import { Badge } from "@/components/ui/badge";
import { logoutAction } from "@/server/actions/auth";
import { markInboxReadAction } from "@/server/actions/merchant/store";
import type { Permission } from "@/config/permissions";

type NavItem = { href: string; label: string; icon: React.ComponentType<{ className?: string }>; perm: Permission; exact?: boolean };
type NavGroup = { label?: string; items: NavItem[] };

const NAV: NavGroup[] = [
  {
    items: [
      { href: "", label: "Home", icon: Home, perm: "store.view", exact: true },
      { href: "/orders", label: "Orders", icon: ShoppingCart, perm: "orders.view" },
      { href: "/products", label: "Products", icon: Package, perm: "products.view" },
      { href: "/inventory", label: "Inventory", icon: Boxes, perm: "products.view" },
      { href: "/categories", label: "Categories", icon: FolderTree, perm: "products.view" },
      { href: "/collections", label: "Collections", icon: Layers, perm: "products.view" },
      { href: "/customers", label: "Customers", icon: Users, perm: "customers.view" },
      { href: "/discounts", label: "Discounts", icon: Percent, perm: "discounts.edit" },
      { href: "/reviews", label: "Reviews", icon: Star, perm: "reviews.manage" },
      { href: "/analytics", label: "Analytics", icon: BarChart3, perm: "analytics.view" },
    ],
  },
  {
    label: "Online store",
    items: [
      { href: "/builder", label: "Website builder", icon: LayoutTemplate, perm: "builder.edit" },
      { href: "/pages", label: "Pages & menus", icon: FileText, perm: "builder.edit" },
      { href: "/themes", label: "Themes", icon: Palette, perm: "builder.edit" },
      { href: "/media", label: "Media library", icon: ImageIcon, perm: "media.edit" },
      { href: "/messages", label: "Messages", icon: Mail, perm: "customers.view" },
    ],
  },
  {
    label: "Manage",
    items: [
      { href: "/settings", label: "Settings", icon: Settings, perm: "store.settings" },
      { href: "/domains", label: "Domains", icon: Globe, perm: "domains.manage" },
      { href: "/staff", label: "Staff", icon: UserCog, perm: "staff.manage" },
      { href: "/billing", label: "Plan & billing", icon: CreditCard, perm: "store.view" },
      { href: "/support", label: "Support", icon: LifeBuoy, perm: "store.view" },
    ],
  },
];

export type ShellStore = { id: string; name: string; status: string; role: string; logoUrl: string | null };
export type InboxEntry = { id: string; title: string; body: string; href: string | null; read: boolean; createdAt: string };

function NavList({ base, permissions, onNavigate }: { base: string; permissions: Set<string>; onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Dashboard" className="space-y-5">
      {NAV.map((g, gi) => {
        const items = g.items.filter((i) => permissions.has(i.perm));
        if (!items.length) return null;
        return (
          <div key={gi}>
            {g.label ? <p className="mb-1 px-3 text-[11px] font-semibold tracking-wider text-fg-subtle uppercase">{g.label}</p> : null}
            <ul className="space-y-0.5">
              {items.map((i) => {
                const href = `${base}${i.href}`;
                const active = i.exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
                return (
                  <li key={i.href}>
                    <Link href={href} onClick={onNavigate} aria-current={active ? "page" : undefined} className={cn("flex items-center gap-2.5 rounded-lg px-3 py-1.5 text-sm transition-colors", active ? "bg-brand-soft font-medium text-brand" : "text-fg-muted hover:bg-surface-2 hover:text-fg")}>
                      <i.icon className="size-4 shrink-0" />
                      {i.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}

function StoreSwitcher({ current, stores }: { current: ShellStore; stores: ShellStore[] }) {
  return (
    <Menu>
      <MenuTrigger className="flex w-full items-center gap-2.5 rounded-lg border border-border bg-surface px-2.5 py-2 text-left hover:bg-surface-2">
        <span className="grid size-8 shrink-0 place-items-center overflow-hidden rounded-md bg-brand-soft text-brand">
          {current.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={current.logoUrl} alt="" className="size-full object-contain" />
          ) : (
            <StoreIcon className="size-4" />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-fg">{current.name}</span>
          <span className="block text-xs text-fg-muted capitalize">{current.status.toLowerCase()}</span>
        </span>
        <ChevronsUpDown className="size-4 shrink-0 text-fg-subtle" />
      </MenuTrigger>
      <MenuContent align="start" className="w-64">
        <MenuLabel>Your stores</MenuLabel>
        {stores.map((s) => (
          <MenuItem key={s.id} asChild>
            <Link href={`/merchant/${s.id}`} aria-current={s.id === current.id ? "true" : undefined}>
              <StoreIcon />
              <span className="flex-1 truncate">{s.name}</span>
              {s.id === current.id ? <Badge tone="brand">Current</Badge> : null}
            </Link>
          </MenuItem>
        ))}
        <MenuSeparator />
        <MenuItem asChild>
          <Link href="/merchant/new">
            <Plus /> Create another store
          </Link>
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}

function InboxBell({ storeId, unread, items }: { storeId: string; unread: number; items: InboxEntry[] }) {
  const [pending, start] = useTransition();
  const base = `/merchant/${storeId}`;
  const fmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  return (
    <Menu>
      <MenuTrigger className="relative grid size-8 place-items-center rounded-lg text-fg-muted hover:bg-surface-2 hover:text-fg" aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}>
        <Bell className="size-4" />
        {unread ? <span className="absolute top-1 right-1 size-2 rounded-full bg-danger" aria-hidden /> : null}
      </MenuTrigger>
      <MenuContent className="w-80 p-0">
        <div className="flex items-center justify-between border-b border-border px-3 py-2">
          <p className="text-sm font-semibold">Notifications</p>
          {unread ? (
            <button type="button" className="text-xs text-brand hover:underline disabled:opacity-50" disabled={pending} onClick={() => start(async () => void (await markInboxReadAction(storeId, "all")))}>
              Mark all read
            </button>
          ) : null}
        </div>
        <div className="max-h-96 overflow-y-auto p-1">
          {items.length ? (
            items.map((i) => (
              <MenuItem key={i.id} asChild className="items-start">
                <Link href={i.href ? (i.href.startsWith("/merchant/") ? i.href : `${base}${i.href === "/" ? "" : i.href}`) : base} onClick={() => !i.read && markInboxReadAction(storeId, i.id)}>
                  <span className={cn("mt-1.5 size-1.5 shrink-0 rounded-full", i.read ? "bg-transparent" : "bg-brand")} aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className={cn("block text-sm", !i.read && "font-medium")}>{i.title}</span>
                    {i.body ? <span className="line-clamp-2 block text-xs text-fg-muted">{i.body}</span> : null}
                    <span className="block text-[11px] text-fg-subtle">{fmt.format(new Date(i.createdAt))}</span>
                  </span>
                </Link>
              </MenuItem>
            ))
          ) : (
            <p className="px-3 py-8 text-center text-sm text-fg-muted">You&apos;re all caught up.</p>
          )}
        </div>
      </MenuContent>
    </Menu>
  );
}

function UserMenu({ user }: { user: { name: string; email: string; isSuperAdmin: boolean } }) {
  const initials = user.name
    .split(/\s+/)
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
  return (
    <Menu>
      <MenuTrigger className="grid size-8 place-items-center rounded-full bg-surface-2 text-xs font-semibold text-fg hover:ring-2 hover:ring-border" aria-label="Account menu">
        {initials || "?"}
      </MenuTrigger>
      <MenuContent className="w-60">
        <div className="px-2.5 py-2">
          <p className="truncate text-sm font-medium">{user.name}</p>
          <p className="truncate text-xs text-fg-muted">{user.email}</p>
        </div>
        <MenuSeparator />
        <MenuItem asChild>
          <Link href="/merchant/account">
            <UserCog /> Account & security
          </Link>
        </MenuItem>
        <MenuItem asChild>
          <Link href="/merchant">
            <StoreIcon /> All stores
          </Link>
        </MenuItem>
        {user.isSuperAdmin ? (
          <MenuItem asChild>
            <Link href="/admin">
              <Settings /> Platform admin
            </Link>
          </MenuItem>
        ) : null}
        <MenuSeparator />
        <MenuItem onSelect={() => void logoutAction()}>
          <LogOut /> Sign out
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}

export function MerchantShell({
  store,
  stores,
  permissions,
  user,
  storefrontUrl,
  inbox,
  unread,
  banner,
  children,
}: {
  store: ShellStore;
  stores: ShellStore[];
  permissions: string[];
  user: { name: string; email: string; isSuperAdmin: boolean };
  storefrontUrl: string;
  inbox: InboxEntry[];
  unread: number;
  banner: React.ReactNode;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const perms = new Set(permissions);
  const base = `/merchant/${store.id}`;
  const sidebar = (onNavigate?: () => void) => (
    <div className="flex h-full flex-col gap-5 p-3">
      <Link href="/merchant" className="flex items-center gap-2 px-1.5 pt-1 font-display text-[15px] font-bold tracking-tight" onClick={onNavigate}>
        <LogoMark className="size-6" /> Start Now
      </Link>
      <StoreSwitcher current={store} stores={stores} />
      <div className="min-h-0 flex-1 overflow-y-auto pr-1">
        <NavList base={base} permissions={perms} onNavigate={onNavigate} />
      </div>
      <a href={storefrontUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-fg-muted hover:bg-surface-2 hover:text-fg">
        <ExternalLink className="size-4" /> View storefront
      </a>
    </div>
  );
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[248px_1fr]">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:bg-surface focus:px-3 focus:py-2">
        Skip to content
      </a>
      <aside className="sticky top-0 hidden h-dvh border-r border-border bg-surface lg:block">{sidebar()}</aside>
      <Dialog.Root open={open} onOpenChange={setOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="animate-overlay-in fixed inset-0 z-50 bg-black/40 lg:hidden" />
          <Dialog.Content className="fixed inset-y-0 left-0 z-50 w-[min(86vw,280px)] bg-surface shadow-pop lg:hidden">
            <Dialog.Title className="sr-only">Navigation</Dialog.Title>
            <Dialog.Description className="sr-only">Dashboard navigation</Dialog.Description>
            <Dialog.Close className="absolute top-3 right-3 rounded-md p-1.5 text-fg-muted hover:bg-surface-2" aria-label="Close navigation">
              <X className="size-4" />
            </Dialog.Close>
            {sidebar(() => setOpen(false))}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-border bg-bg/85 px-4 backdrop-blur sm:px-6">
          <button type="button" className="grid size-8 place-items-center rounded-lg hover:bg-surface-2 lg:hidden" onClick={() => setOpen(true)} aria-label="Open navigation">
            <MenuIcon className="size-5" />
          </button>
          <p className="truncate text-sm font-medium lg:hidden">{store.name}</p>
          <div className="ml-auto flex items-center gap-1">
            <ThemeToggle />
            <InboxBell storeId={store.id} unread={unread} items={inbox} />
            <UserMenu user={user} />
          </div>
        </header>
        {banner}
        <main id="main" className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
