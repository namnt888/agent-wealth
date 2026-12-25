"use client";

import { useEffect, useState } from "react";
import App from "../App";

export function FinLedgerClientRoot() {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return (
      <div className="min-h-screen bg-light-background flex items-center justify-center p-gutter-xl">
        <div className="inline-flex items-center gap-3 px-4 py-3 rounded-md border border-light-outline-variant bg-light-surface shadow-sm text-body-md text-light-on-surface-variant">
          <span className="w-4 h-4 rounded-full border-2 border-light-primary border-t-transparent animate-spin" />
          <span>Đang tải FinLedger...</span>
        </div>
      </div>
    );
  }

  return <App />;
}
