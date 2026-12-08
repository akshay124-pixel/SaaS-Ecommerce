import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getOrderDetail } from "@/server/services/order.service";
import { getStore } from "@/server/services/store.service";
import { getSettings } from "@/server/services/settings.service";
import { AppError } from "@/lib/errors";
import { formatMoney } from "@/lib/money";
import { PrintButton } from "@/components/merchant/print-button";
import { pageCtx } from "@/app/merchant/_lib";

export const metadata: Metadata = { title: "Print", robots: { index: false, follow: false } };

type Addr = { name?: string | null; phone?: string | null; line1?: string | null; line2?: string | null; landmark?: string | null; city?: string | null; state?: string | null; pincode?: string | null };
const lines = (a: Addr | null | undefined) => (a ? [a.name, a.line1, a.line2, a.landmark, [a.city, a.state, a.pincode].filter(Boolean).join(", "), a.phone ? `Phone: ${a.phone}` : ""].filter(Boolean) : []);

/** Tax included in a tax-inclusive amount at `rateBp` basis points (same formula as checkout pricing). */
const includedTax = (amount: number, rateBp: number) => (rateBp > 0 ? Math.round((amount * rateBp) / (10000 + rateBp)) : 0);

export default async function PrintOrder({ params, searchParams }: { params: Promise<{ storeId: string; orderId: string }>; searchParams: Promise<{ doc?: string }> }) {
  const [{ storeId, orderId }, sp] = await Promise.all([params, searchParams]);
  const doc = sp.doc === "slip" ? "slip" : "invoice";
  const ctx = await pageCtx(storeId, "orders.view", `/print/${orderId}`);
  const [detail, store, settings] = await Promise.all([
    getOrderDetail(ctx, orderId).catch((e) => {
      if (e instanceof AppError && ["NOT_FOUND", "VALIDATION", "BAD_REQUEST"].includes(e.code)) notFound();
      throw e;
    }),
    getStore(ctx),
    getSettings(ctx),
  ]);
  const o = detail.order;
  const b = settings.business ?? {};
  const seller = b.address as Addr | null | undefined;
  const ship = o.shippingAddress as Addr;
  const gstin = (b.gstin ?? "").trim();
  const intraState = Boolean(seller?.state && ship?.state && seller.state.toLowerCase() === ship.state.toLowerCase());
  const tz = store.timezone || "Asia/Kolkata";
  const date = new Date(o.placedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: tz });
  const items = o.items as { name: string; variantTitle?: string; sku?: string; qty: number; unitPrice: number; lineTotal: number; lineDiscount?: number; taxRateBp?: number }[];
  const taxRows = items.map((i) => {
    const net = i.lineTotal - (i.lineDiscount ?? 0);
    return { net, tax: includedTax(net, i.taxRateBp ?? 0), rate: i.taxRateBp ?? 0 };
  });

  return (
    <main className="mx-auto max-w-3xl bg-white px-8 py-10 text-[13px] text-black print:max-w-none print:p-0">
      <div className="mb-6 flex justify-end gap-2 print:hidden">
        <PrintButton />
      </div>
      <header className="flex items-start justify-between gap-6 border-b border-black/20 pb-4">
        <div>
          <p className="text-lg font-semibold">{b.legalName || store.name}</p>
          {lines(seller).map((l, i) => (
            <p key={i}>{l}</p>
          ))}
          {gstin ? <p>GSTIN: {gstin}</p> : null}
          {b.supportEmail ? <p>{b.supportEmail}</p> : null}
        </div>
        <div className="text-right">
          <p className="text-lg font-semibold">{doc === "slip" ? "Packing slip" : gstin ? "Tax invoice" : "Invoice"}</p>
          {doc === "invoice" ? <p>Invoice no. {(b.invoicePrefix || "INV").toUpperCase()}-{o.number}</p> : null}
          <p>Order #{o.number}</p>
          <p>Date: {date}</p>
          <p>Payment: {o.paymentMethod === "COD" ? "Cash on delivery" : o.paymentMethod}</p>
        </div>
      </header>

      <section className="grid grid-cols-2 gap-6 border-b border-black/20 py-4">
        <div>
          <p className="mb-1 font-semibold">Ship to</p>
          {lines(ship).map((l, i) => (
            <p key={i}>{l}</p>
          ))}
        </div>
        {doc === "invoice" ? (
          <div>
            <p className="mb-1 font-semibold">Bill to</p>
            <p>{ship?.name}</p>
            <p>{o.email}</p>
            {gstin && ship?.state ? <p>Place of supply: {ship.state}</p> : null}
          </div>
        ) : null}
      </section>

      <table className="mt-4 w-full border-collapse">
        <thead>
          <tr className="border-b border-black/40 text-left">
            <th className="py-2">Item</th>
            <th className="py-2">SKU</th>
            <th className="py-2 text-right">Qty</th>
            {doc === "invoice" ? (
              <>
                <th className="py-2 text-right">Unit price</th>
                {gstin ? <th className="py-2 text-right">GST</th> : null}
                <th className="py-2 text-right">Amount</th>
              </>
            ) : (
              <th className="py-2 text-right">Packed</th>
            )}
          </tr>
        </thead>
        <tbody>
          {items.map((i, k) => (
            <tr key={k} className="border-b border-black/10 align-top">
              <td className="py-2">
                {i.name}
                {i.variantTitle ? <span className="block text-black/60">{i.variantTitle}</span> : null}
              </td>
              <td className="py-2">{i.sku || "—"}</td>
              <td className="py-2 text-right tabular-nums">{i.qty}</td>
              {doc === "invoice" ? (
                <>
                  <td className="py-2 text-right tabular-nums">{formatMoney(i.unitPrice)}</td>
                  {gstin ? <td className="py-2 text-right tabular-nums">{taxRows[k].rate ? `${taxRows[k].rate / 100}%` : "—"}</td> : null}
                  <td className="py-2 text-right tabular-nums">
                    {formatMoney(taxRows[k].net)}
                    {i.lineDiscount ? <span className="block text-black/60">after {formatMoney(i.lineDiscount)} off</span> : null}
                  </td>
                </>
              ) : (
                <td className="py-2 text-right">☐</td>
              )}
            </tr>
          ))}
        </tbody>
      </table>

      {doc === "invoice" ? (
        <section className="mt-4 ml-auto w-72 space-y-1">
          <Row label="Items" value={formatMoney(o.subtotal)} />
          {o.discount ? <Row label="Discount" value={`−${formatMoney(o.discount)}`} /> : null}
          <Row label="Shipping" value={o.shippingFee ? formatMoney(o.shippingFee) : "Free"} />
          {o.codFee ? <Row label="COD fee" value={formatMoney(o.codFee)} /> : null}
          <div className="border-t border-black/40 pt-1">
            <Row label="Total" value={formatMoney(o.total)} bold />
          </div>
          {gstin && o.taxIncluded ? (
            <div className="pt-2 text-black/70">
              {intraState ? (
                <>
                  <Row label="Includes CGST" value={formatMoney(Math.floor(o.taxIncluded / 2))} />
                  <Row label="Includes SGST" value={formatMoney(o.taxIncluded - Math.floor(o.taxIncluded / 2))} />
                </>
              ) : (
                <Row label="Includes IGST" value={formatMoney(o.taxIncluded)} />
              )}
            </div>
          ) : null}
        </section>
      ) : (
        <p className="mt-6">
          Items: {items.reduce((n, i) => n + i.qty, 0)} · {o.paymentMethod === "COD" ? `Collect ${formatMoney(o.total)} on delivery` : "Prepaid"}
        </p>
      )}

      <footer className="mt-10 border-t border-black/20 pt-3 text-[11px] text-black/60">
        {doc === "invoice"
          ? gstin
            ? "Prices are inclusive of GST. Tax split is based on the seller's and the delivery address's state. This is a computer-generated invoice."
            : "This is a computer-generated invoice. The seller has not provided a GSTIN."
          : `Thank you for shopping with ${store.name}.`}
      </footer>
    </main>
  );
}

function Row({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <p className={`flex justify-between ${bold ? "font-semibold" : ""}`}>
      <span>{label}</span>
      <span className="tabular-nums">{value}</span>
    </p>
  );
}
