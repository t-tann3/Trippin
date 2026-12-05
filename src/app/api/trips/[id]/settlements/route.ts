import { requireAccount } from "@/server/session";
import { LedgerError, addSettlement } from "@/server/store";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const account = await requireAccount(request);
    const body = (await request.json()) as {
      from?: unknown;
      to?: unknown;
      amountCents?: unknown;
      note?: unknown;
    };
    return Response.json(
      await addSettlement(id, {
        from: body.from,
        to: body.to,
        amountCents: body.amountCents,
        note: body.note,
      }, account.id),
    );
  } catch (error) {
    if (error instanceof LedgerError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    if (error instanceof SyntaxError) {
      return Response.json({ error: "That request was not valid JSON." }, { status: 400 });
    }
    throw error;
  }
}
