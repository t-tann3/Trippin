import { requireAccount } from "@/server/session";
import { LedgerError, resetTrips } from "@/server/store";

export async function POST(request: Request) {
  if (process.env.NODE_ENV === "production") {
    return Response.json({ error: "Sample reset is off." }, { status: 403 });
  }
  try {
    const account = await requireAccount(request);
    return Response.json(await resetTrips(account.id));
  } catch (error) {
    if (error instanceof LedgerError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}
