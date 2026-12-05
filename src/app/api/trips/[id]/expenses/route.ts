import { requireAccount } from "@/server/session";
import { LedgerError, addExpense } from "@/server/store";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const account = await requireAccount(request);
    const body = (await request.json()) as {
      title?: unknown;
      amountCents?: unknown;
      paidBy?: unknown;
      splitAmong?: unknown;
      category?: unknown;
      date?: unknown;
      note?: unknown;
    };
    return Response.json(
      await addExpense(id, {
        title: body.title,
        amountCents: body.amountCents,
        paidBy: body.paidBy,
        splitAmong: body.splitAmong,
        category: body.category,
        date: body.date,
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
