import type { Metadata } from "next";
import Link from "next/link";
import { Heart } from "lucide-react";
import { cardsByIds } from "@/server/services/storefront.service";
import { ProductGrid } from "@/components/storefront/product-card";
import { requireOpenSite, headerState, privateMeta } from "../_lib";

export const metadata: Metadata = { title: "Wishlist", ...privateMeta };

export default async function WishlistPage({ params }: { params: Promise<{ site: string }> }) {
  const { site } = await params;
  const { store, ctx, base } = await requireOpenSite(site);
  const { wished, customer } = await headerState(store.id);
  const products = wished.length ? await cardsByIds(store.id, wished) : [];
  return (
    <div className="sf-container py-10 @3xl:py-14">
      <h1 className="mb-2 font-sf-heading text-[2em] leading-tight">Wishlist</h1>
      {!customer ? (
        <p className="mb-8 text-[0.9em] opacity-70">
          Saved on this device.{" "}
          <Link href={`${base}/account/login?next=${encodeURIComponent(`${base}/wishlist`)}`} className="underline">
            Sign in
          </Link>{" "}
          to keep your wishlist across devices.
        </p>
      ) : (
        <div className="mb-8" />
      )}
      {products.length ? (
        <ProductGrid ctx={ctx} products={products} wished={wished} />
      ) : (
        <div className="flex flex-col items-center gap-4 py-16 text-center">
          <Heart className="size-10 opacity-40" aria-hidden />
          <p className="text-[1.1em]">Nothing saved yet.</p>
          <Link href={`${base}/shop`} className="sf-btn sf-btn-primary" data-style={ctx.theme.buttons.style}>
            Browse products
          </Link>
        </div>
      )}
    </div>
  );
}
