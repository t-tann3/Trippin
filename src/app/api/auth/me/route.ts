import { connection } from "next/server";
import { requireAccount } from "@/server/session";
import { LedgerError } from "@/server/store";

export async function GET(request: Request) {
  await connection();
  try {
    return Response.json(await requireAccount(request));
  } catch (error) {
    if (error instanceof LedgerError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}
