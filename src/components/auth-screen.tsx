"use client";

import { useState, type FormEvent } from "react";
import { api } from "@/lib/api";
import type { PublicAccount } from "@/server/types";

export function AuthScreen({ onReady }: { onReady: (account: PublicAccount) => void }) {
  const [mode, setMode] = useState<"create" | "login">("create");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const account = await api<PublicAccount>(mode === "create" ? "/api/auth/signup" : "/api/auth/login", {
        method: "POST",
        body: JSON.stringify(
          mode === "create" ? { name, email, password } : { email, password },
        ),
      });
      onReady(account);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not sign in.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="shell">
      <header className="topbar">
        <div>
          <p className="brand-name">Trippin</p>
          <p className="brand-kicker">Trip costs, kept honest.</p>
        </div>
      </header>
      <main className="auth-card">
        <h1>{mode === "create" ? "Create an account" : "Log in"}</h1>
        <p className="hero-sub">
          {mode === "create"
            ? "Use this to start a trip or join one with a code."
            : "Welcome back. Your trips are tied to this account."}
        </p>
        <form className="fields" onSubmit={(event) => void onSubmit(event)}>
          {error ? <p className="banner">{error}</p> : null}
          {mode === "create" ? (
            <label className="field">
              Name friends will see
              <input value={name} onChange={(event) => setName(event.target.value)} required autoFocus />
            </label>
          ) : null}
          <label className="field">
            Email
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
              required
              autoFocus={mode === "login"}
            />
          </label>
          <label className="field">
            Password
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete={mode === "create" ? "new-password" : "current-password"}
              minLength={8}
              required
            />
          </label>
          <div className="sheet-actions">
            <button className="btn btn-primary" type="submit" disabled={busy}>
              {busy ? "Saving…" : mode === "create" ? "Create account" : "Log in"}
            </button>
          </div>
        </form>
        <button
          className="btn-text"
          type="button"
          onClick={() => {
            setMode((current) => (current === "create" ? "login" : "create"));
            setError(null);
          }}
        >
          {mode === "create" ? "Already have an account? Log in" : "New here? Create an account"}
        </button>
      </main>
    </div>
  );
}
