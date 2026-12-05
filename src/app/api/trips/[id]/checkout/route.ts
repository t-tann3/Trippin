import Stripe from "stripe";
import { startShareCheckout } from "@/server/checkout";
import { requireAccount } from "@/server/session";
import { LedgerError } from "@/server/store";

function requestOrigin(request: Request) {
  const configured = process.env.APP_URL?.replace(/\/$/, "");
  if (configured) return configured;
  const host = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const proto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() || "https";
  if (host) return `${proto}://${host}`;
  return new URL(request.url).origin;
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const account = await requireAccount(request);
    const body = (await request.json()) as { from?: unknown; to?: unknown };
    const origin = requestOrigin(request);
    return Response.json(
      await startShareCheckout({
        tripId: id,
        from: body.from,
        to: body.to,
        origin,
        userId: account.id,
      }),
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
