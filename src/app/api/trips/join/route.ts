import { connection } from "next/server";
import { requireAccount } from "@/server/session";
import { LedgerError, joinTrip } from "@/server/store";

export async function POST(request: Request) {
  await connection();
  try {
    const account = await requireAccount(request);
    const body = (await request.json()) as { code?: unknown };
    return Response.json(await joinTrip(body.code, account.id));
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
