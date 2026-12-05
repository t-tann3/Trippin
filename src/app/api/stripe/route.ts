import { connection } from "next/server";
import { stripeConnection } from "@/server/stripe";

export async function GET() {
  await connection();
  return Response.json(stripeConnection());
}
