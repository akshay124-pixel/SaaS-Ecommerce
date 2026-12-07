import type { Metadata } from "next";

export const metadata: Metadata = { title: "Terms of service" };

export default function TermsPage() {
  return (
    <>
      <h1>Terms of service</h1>
      <p>These terms govern your use of the CommerceOS platform (the &quot;Service&quot;) operated by [Operator legal name] (&quot;we&quot;, &quot;us&quot;).</p>
      <h2>1. Accounts</h2>
      <p>You must provide accurate information when registering and keep your password confidential. You are responsible for activity under your account and for the staff members you invite.</p>
      <h2>2. Your store</h2>
      <p>You are the seller of record for products listed in your store. You are responsible for your products, pricing, taxes, policies, fulfilment, returns and compliance with applicable laws, including consumer protection and e-commerce rules.</p>
      <h2>3. Subscriptions</h2>
      <p>Paid features are provided under the plan shown in your dashboard. If a subscription lapses, your storefront may stop accepting orders; your data is retained as described in our privacy policy.</p>
      <h2>4. Acceptable use</h2>
      <p>You may not use the Service to sell prohibited or illegal goods, infringe intellectual property, send spam, or attempt to access other merchants&apos; data. We may suspend stores that violate these terms.</p>
      <h2>5. Data</h2>
      <p>You own your store content and customer data. We process it to provide the Service as described in the privacy policy.</p>
      <h2>6. Liability</h2>
      <p>[Limitation of liability, warranty disclaimer and governing law to be completed by the operator.]</p>
      <h2>7. Contact</h2>
      <p>[Operator contact address and grievance officer details.]</p>
    </>
  );
}
