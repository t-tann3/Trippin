import { connection } from "next/server";
import { verifyPassword } from "@/server/passwords";
import { jsonWithCookie, sessionCookie } from "@/server/session";
import { LedgerError, accountByEmail } from "@/server/store";

export async function POST(request: Request) {
  await connection();
  try {
    const body = (await request.json()) as { email?: unknown; password?: unknown };
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const account = email ? await accountByEmail(email) : null;
    if (!account || !verifyPassword(password, account.passwordHash)) {
      throw new LedgerError(401, "That email or password does not match.");
    }
    return jsonWithCookie(
      { id: account.id, name: account.name, email: account.email },
      sessionCookie(account.id),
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
