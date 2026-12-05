import { requireAccount } from "@/server/session";
import { LedgerError, markNoticesSeen } from "@/server/store";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const account = await requireAccount(request);
    const body = (await request.json()) as { memberId?: unknown };
    return Response.json(await markNoticesSeen(id, body.memberId, account.id));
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
