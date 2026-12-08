import type { Metadata, Viewport } from "next";
import { Toaster } from "sonner";
import { fontVariables } from "@/lib/ui/fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Start Now — Launch your online store", template: "%s · Start Now" },
  description: "Create a branded online store, customise it visually, sell with cash on delivery and manage orders, inventory and customers from one dashboard.",
  applicationName: "Start Now",
  icons: { icon: "/favicon.ico" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f7f7f5" },
    { media: "(prefers-color-scheme: dark)", color: "#0e1013" },
  ],
};

/** Applies the saved colour scheme before paint to avoid a flash. Static string, no user input. */
const themeScript = `try{var t=localStorage.getItem("cos-theme");var d=t?t==="dark":matchMedia("(prefers-color-scheme: dark)").matches;if(d)document.documentElement.classList.add("dark")}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={fontVariables} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-dvh">
        {children}
        <Toaster position="top-center" richColors closeButton />
      </body>
    </html>
  );
}
