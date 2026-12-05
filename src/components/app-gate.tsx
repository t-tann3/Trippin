"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { PublicAccount } from "@/server/types";
import { AuthScreen } from "@/components/auth-screen";
import { TripBoard } from "@/components/trip-board";

export function AppGate() {
  const [account, setAccount] = useState<PublicAccount | null | undefined>(undefined);

  const loadAccount = useCallback(async () => {
    try {
      setAccount(await api<PublicAccount>("/api/auth/me"));
    } catch {
      setAccount(null);
    }
  }, []);

  const onSignedOut = useCallback(() => setAccount(null), []);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      void loadAccount();
    }, 0);
    return () => window.clearTimeout(timeout);
  }, [loadAccount]);

  if (account === undefined) {
    return (
      <div className="shell">
        <p className="banner">Opening the ledger…</p>
      </div>
    );
  }

  if (account === null) return <AuthScreen onReady={setAccount} />;

  return <TripBoard account={account} onSignedOut={onSignedOut} />;
}
