import { connection } from "next/server";
import { LedgerError, createTrip, listTrips } from "@/server/store";

export async function GET() {
  await connection();
  return Response.json(await listTrips());
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      name?: unknown;
      destination?: unknown;
      startDate?: unknown;
      endDate?: unknown;
      yourName?: unknown;
      friends?: unknown;
    };
    return Response.json(
      await createTrip({
        name: body.name,
        destination: body.destination,
        startDate: body.startDate,
        endDate: body.endDate,
        yourName: body.yourName,
        friends: body.friends,
      }),
    );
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
