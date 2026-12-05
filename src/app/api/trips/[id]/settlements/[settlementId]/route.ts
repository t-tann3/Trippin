import { LedgerError, removeSettlement } from "@/server/store";

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string; settlementId: string }> },
) {
  try {
    const { id, settlementId } = await params;
    return Response.json(await removeSettlement(id, settlementId));
  } catch (error) {
    if (error instanceof LedgerError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}
