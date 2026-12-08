import type { Metadata } from "next";
import Link from "next/link";
import { ShoppingBag } from "lucide-react";
import { getCartView } from "@/server/services/cart.service";
import { CartView } from "@/components/storefront/commerce";
import { requireOpenSite, cartOwner, privateMeta } from "../_lib";

export const metadata: Metadata = { title: "Your cart", ...privateMeta };

export default async function CartPage({ params }: { params: Promise<{ site: string }> }) {
  const { site } = await params;
  const { store, ctx, base } = await requireOpenSite(site);
  const view = await getCartView(await cartOwner(store.id));
  return (
    <div className="sf-container py-10 @3xl:py-14">
      <h1 className="mb-8 font-sf-heading text-[2em] leading-tight">Your cart</h1>
      {view.lines.length ? (
        <CartView lines={view.lines} pricing={view.pricing} couponCode={view.couponCode} hasIssues={view.hasIssues} base={base} style={ctx.theme.buttons.style} checkoutHref={`${base}/checkout`} />
      ) : (
        <div className="flex flex-col items-center gap-4 py-16 text-center">
          <ShoppingBag className="size-10 opacity-40" aria-hidden />
          <p className="text-[1.1em]">Your cart is empty.</p>
          <Link href={`${base}/shop`} className="sf-btn sf-btn-primary" data-style={ctx.theme.buttons.style}>
            Start shopping
          </Link>
        </div>
      )}
    </div>
  );
}
