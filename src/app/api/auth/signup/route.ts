import { connection } from "next/server";
import { hashPassword } from "@/server/passwords";
import { jsonWithCookie, sessionCookie } from "@/server/session";
import { LedgerError, createAccount } from "@/server/store";

function emailOf(value: unknown): string {
  if (typeof value !== "string") throw new LedgerError(400, "Email is required.");
  const email = value.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120) {
    throw new LedgerError(400, "Enter a valid email.");
  }
  return email;
}

function passwordOf(value: unknown): string {
  if (typeof value !== "string" || value.length < 8) {
    throw new LedgerError(400, "Use a password of at least 8 characters.");
  }
  if (value.length > 200) throw new LedgerError(400, "That password is too long.");
  return value;
}

export async function POST(request: Request) {
  await connection();
  try {
    const body = (await request.json()) as { name?: unknown; email?: unknown; password?: unknown };
    if (typeof body.name !== "string" || !body.name.trim() || body.name.trim().length > 40) {
      throw new LedgerError(400, "Enter the name friends will see.");
    }
    const account = await createAccount({
      name: body.name.trim(),
      email: emailOf(body.email),
      passwordHash: hashPassword(passwordOf(body.password)),
    });
    return jsonWithCookie(account, sessionCookie(account.id));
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
