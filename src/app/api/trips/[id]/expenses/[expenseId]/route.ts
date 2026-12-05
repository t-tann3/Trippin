import { LedgerError, removeExpense } from "@/server/store";

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string; expenseId: string }> },
) {
  try {
    const { id, expenseId } = await params;
    return Response.json(await removeExpense(id, expenseId));
  } catch (error) {
    if (error instanceof LedgerError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}
