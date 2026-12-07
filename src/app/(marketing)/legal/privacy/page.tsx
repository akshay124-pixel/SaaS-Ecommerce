import type { Metadata } from "next";

export const metadata: Metadata = { title: "Privacy policy" };

export default function PrivacyPage() {
  return (
    <>
      <h1>Privacy policy</h1>
      <p>This policy explains how [Operator legal name] processes personal data on the CommerceOS platform.</p>
      <h2>Information we collect</h2>
      <p>Merchant account details (name, email, phone), store configuration, and data merchants store about their customers and orders. We also record technical information such as IP address and browser type for security, rate limiting and audit logs.</p>
      <h2>How we use it</h2>
      <p>To operate stores, process orders, send transactional emails, prevent abuse and provide support. We do not sell personal data.</p>
      <h2>Merchants as data controllers</h2>
      <p>Each merchant is responsible for the customer data collected through their storefront and must publish their own privacy policy to their customers.</p>
      <h2>Cookies</h2>
      <p>We use essential cookies for sign-in sessions, carts and wishlists. We do not use advertising cookies.</p>
      <h2>Retention</h2>
      <p>[Retention periods to be completed by the operator.]</p>
      <h2>Your rights</h2>
      <p>[Access, correction and deletion procedures and grievance officer contact to be completed by the operator.]</p>
    </>
  );
}
