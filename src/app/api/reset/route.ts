import { LedgerError, resetTrips } from "@/server/store";

export async function POST() {
  if (process.env.NODE_ENV === "production") {
    return Response.json({ error: "Sample reset is off." }, { status: 403 });
  }
  try {
    return Response.json(await resetTrips());
  } catch (error) {
    if (error instanceof LedgerError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}
