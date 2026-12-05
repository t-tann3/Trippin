import { requireAccount } from "@/server/session";
import { LedgerError, removeSettlement } from "@/server/store";

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string; settlementId: string }> },
) {
  try {
    const { id, settlementId } = await params;
    const account = await requireAccount(_request);
    return Response.json(await removeSettlement(id, settlementId, account.id));
  } catch (error) {
    if (error instanceof LedgerError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}
