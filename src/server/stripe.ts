import Stripe from "stripe";
import { LedgerError } from "./store";

let stripe: Stripe | null = null;
let stripeKey: string | null = null;

export function stripeClient(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) {
    throw new LedgerError(
      503,
      "Stripe is not configured. Add a restricted key as STRIPE_SECRET_KEY.",
    );
  }
  if (!stripe || stripeKey !== key) {
    stripe = new Stripe(key, { apiVersion: "2026-11-18.endive" });
    stripeKey = key;
  }
  return stripe;
}

export function stripeConnection(): { checkout: boolean; webhook: boolean } {
  return {
    checkout: Boolean(process.env.STRIPE_SECRET_KEY),
    webhook: Boolean(process.env.STRIPE_WEBHOOK_SECRET),
  };
}

export function webhookSecret(): string {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) {
    throw new LedgerError(503, "Stripe webhook is not configured. Add STRIPE_WEBHOOK_SECRET.");
  }
  return secret;
}
