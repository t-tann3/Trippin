import Stripe from "stripe";
import { startShareCheckout } from "@/server/checkout";
import { LedgerError } from "@/server/store";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const body = (await request.json()) as { from?: unknown; to?: unknown };
    const origin = new URL(request.url).origin;
    return Response.json(
      await startShareCheckout({ tripId: id, from: body.from, to: body.to, origin }),
    );
  } catch (error) {
    if (error instanceof LedgerError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    if (error instanceof SyntaxError) {
      return Response.json({ error: "That request was not valid JSON." }, { status: 400 });
    }
    if (error instanceof Stripe.errors.StripeAuthenticationError) {
      return Response.json({ error: "Stripe rejected the API key." }, { status: 502 });
    }
    if (error instanceof Stripe.errors.StripeError) {
      return Response.json({ error: "Stripe could not start checkout." }, { status: 502 });
    }
    throw error;
  }
}
