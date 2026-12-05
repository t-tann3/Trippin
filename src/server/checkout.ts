import { randomInt } from "crypto";
import type Stripe from "stripe";
import {
  LedgerError,
  applyPaidCheckout,
  markCheckoutFailed,
  quoteShare,
  reusableCheckout,
  saveCheckout,
} from "./store";
import { stripeClient } from "./stripe";

function integrationIdentifier(): string {
  const alphabet = "abcdefghijklmnopqrstuvwxyz";
  let suffix = "";
  for (let i = 0; i < 8; i += 1) suffix += alphabet[randomInt(alphabet.length)];
  return `trippin_share_${suffix}`;
}

export async function startShareCheckout(input: {
  tripId: string;
  from: unknown;
  to: unknown;
  origin: string;
  userId: string;
}): Promise<{ url: string }> {
  const share = await quoteShare(input.tripId, input.from, input.to, input.userId);
  const stripe = stripeClient();
  const existing = await reusableCheckout(input.tripId, share.fromId, share.toId, share.amountCents);
  if (existing) {
    const session = await stripe.checkout.sessions.retrieve(existing.sessionId);
    if (session.status === "open" && session.url) return { url: session.url };
    if (session.status === "complete" && session.payment_status !== "unpaid") {
      throw new LedgerError(
        409,
        "That payment is already with Stripe. The trip updates when it confirms.",
      );
    }
  }

  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    client_reference_id: `${input.tripId}:${share.fromId}:${share.toId}:${share.amountCents}`,
    metadata: {
      tripId: input.tripId,
      fromId: share.fromId,
      toId: share.toId,
    },
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: "usd",
          unit_amount: share.amountCents,
          product_data: {
            name: `${share.tripName} share`,
            description: `${share.fromName} pays ${share.toName}`,
          },
        },
      },
    ],
    success_url: `${input.origin}/?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${input.origin}/?checkout=cancel`,
    integration_identifier: integrationIdentifier(),
  });

  if (!session.url) throw new LedgerError(502, "Stripe did not return a checkout link.");
  await saveCheckout(input.tripId, {
    sessionId: session.id,
    from: share.fromId,
    to: share.toId,
    amountCents: share.amountCents,
    status: "open",
  });
  return { url: session.url };
}

export async function fulfillCheckoutSession(session: Stripe.Checkout.Session) {
  if (session.payment_status === "unpaid") return;
  const metadata = session.metadata ?? {};
  const tripId = metadata.tripId;
  const fromId = metadata.fromId;
  const toId = metadata.toId;
  if (!tripId || !fromId || !toId) return;
  if (session.currency && session.currency !== "usd") return;
  if (session.amount_total == null || session.amount_total <= 0) return;
  await applyPaidCheckout({
    tripId,
    fromId,
    toId,
    amountCents: session.amount_total,
    sessionId: session.id,
  });
}

export async function failCheckoutSession(session: Stripe.Checkout.Session) {
  await markCheckoutFailed(session.id);
}
