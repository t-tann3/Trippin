import { requireAccount } from "@/server/session";
import { LedgerError, removeExpense } from "@/server/store";

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string; expenseId: string }> },
) {
  try {
    const { id, expenseId } = await params;
    const account = await requireAccount(_request);
    return Response.json(await removeExpense(id, expenseId, account.id));
  } catch (error) {
    if (error instanceof LedgerError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}
