import { LedgerError, resetTrips } from "@/server/store";

export async function POST() {
  try {
    return Response.json(resetTrips());
  } catch (error) {
    if (error instanceof LedgerError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}
