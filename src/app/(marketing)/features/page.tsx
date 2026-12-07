import Link from "next/link";
import type { Metadata } from "next";
import { Button } from "@/components/ui/button";
import { SECTIONS } from "@/features/builder/sections";

export const metadata: Metadata = { title: "Features" };

const GROUPS = [
  { title: "Website builder", items: ["Drag-and-drop page sections with live preview", "Desktop, tablet and mobile preview modes", "Undo/redo, autosave and saved checkpoints", "Draft and publish with version history and one-click rollback", "Custom pages, navigation menus and SEO settings", "Shareable private preview links"] },
  { title: "Catalogue & inventory", items: ["Products with up to three options and 100 variants", "SKU, price, MRP, cost price and stock per variant", "Categories and manual or rule-based collections", "Inventory history, manual adjustments and low-stock alerts", "CSV import and export", "Media library with alt text"] },
  { title: "Checkout & orders", items: ["Cash on delivery with fees, minimum and maximum order limits", "Guest checkout or customer accounts", "Coupons with limits, schedules and product rules", "Serviceable PIN codes, states and shipping zones", "Order timeline, notes, invoices and packing slips", "COD collection, failed delivery, RTO and returns"] },
  { title: "Customers & growth", items: ["Customer profiles with order history and notes", "Wishlists and recently viewed products", "Verified-buyer product reviews with moderation", "Newsletter sign-ups and contact form inbox", "Email notifications for orders and shipping", "Sitemaps, canonical URLs and social previews"] },
  { title: "Business insights", items: ["Booked, delivered and collected sales reported separately", "Average order value and repeat customers", "Top products, categories and locations", "Cancellations and returns", "Store-timezone date ranges with comparisons", "CSV export of reports"] },
  { title: "Team & security", items: ["Owner, admin, manager, order, product and analyst roles", "Email invitations for staff", "Audit log of important changes", "Strict isolation between stores", "Rate-limited sign-in with lockout", "Custom domains verified through DNS"] },
];

export default function FeaturesPage() {
  return (
    <div className="container-app py-16 md:py-24">
      <div className="mx-auto max-w-2xl text-center">
        <h1 className="font-display text-4xl font-bold tracking-tight text-fg sm:text-5xl">Everything in one dashboard</h1>
        <p className="mt-4 text-lg text-fg-muted">CommerceOS brings together your website, catalogue, orders, customers and reports so you can run your store from one place.</p>
      </div>
      <div className="mt-14 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {GROUPS.map((g) => (
          <section key={g.title} className="rounded-2xl border border-border bg-surface p-6">
            <h2 className="font-semibold text-fg">{g.title}</h2>
            <ul className="mt-4 space-y-2.5 text-sm text-fg-muted">
              {g.items.map((i) => (
                <li key={i} className="flex gap-2">
                  <span className="mt-2 size-1.5 shrink-0 rounded-full bg-brand" aria-hidden />
                  {i}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <section className="mt-16 rounded-2xl border border-border bg-surface p-8">
        <h2 className="text-lg font-semibold text-fg">{SECTIONS.length} builder sections</h2>
        <div className="mt-4 flex flex-wrap gap-2">
          {SECTIONS.map((s) => (
            <span key={s.type} className="rounded-full border border-border bg-surface-2 px-3 py-1 text-xs text-fg-muted">
              {s.name}
            </span>
          ))}
        </div>
      </section>
      <div className="mt-12 text-center">
        <Button asChild size="lg">
          <Link href="/register">Start your free trial</Link>
        </Button>
      </div>
    </div>
  );
}
