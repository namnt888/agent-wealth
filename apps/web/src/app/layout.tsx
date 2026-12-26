import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "FinLedger • Finance OS v2",
  description: "Personal Finance & Credit Card Cashback Dashboard",
  manifest: "/manifest.json",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="vi" suppressHydrationWarning>
      <body suppressHydrationWarning>
        <div id="finledger-root">{children}</div>
      </body>
    </html>
  );
}
