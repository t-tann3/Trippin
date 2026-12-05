import type Stripe from "stripe";
import { failCheckoutSession, fulfillCheckoutSession } from "@/server/checkout";
import { stripeClient, webhookSecret } from "@/server/stripe";
import { LedgerError } from "@/server/store";

export async function POST(request: Request) {
  const payload = await request.text();
  const signature = request.headers.get("stripe-signature");
  if (!signature) {
    return Response.json({ error: "Missing Stripe signature." }, { status: 400 });
  }

  let event: Stripe.Event;
  try {
    event = stripeClient().webhooks.constructEvent(payload, signature, webhookSecret());
  } catch (error) {
    if (error instanceof LedgerError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    return Response.json({ error: "Invalid Stripe signature." }, { status: 400 });
  }

  try {
    if (
      event.type === "checkout.session.completed" ||
      event.type === "checkout.session.async_payment_succeeded"
    ) {
      await fulfillCheckoutSession(event.data.object);
    } else if (event.type === "checkout.session.async_payment_failed") {
      await failCheckoutSession(event.data.object);
    }
  } catch (error) {
    if (error instanceof LedgerError && error.status === 404) {
      return Response.json({ received: true });
    }
    throw error;
  }

  return Response.json({ received: true });
}
