import { createHmac, timingSafeEqual } from "crypto";
import { LedgerError, findAccount } from "./store";
import type { PublicAccount } from "./types";

const cookieName = "trippin_session";

function secret(): string {
  const value = process.env.SESSION_SECRET;
  if (value) return value;
  if (process.env.NODE_ENV === "production") {
    throw new LedgerError(500, "Set SESSION_SECRET before people can create accounts.");
  }
  return "trippin-dev-session";
}

function sign(userId: string): string {
  const body = Buffer.from(JSON.stringify({ userId, exp: Date.now() + 1000 * 60 * 60 * 24 * 30 })).toString(
    "base64url",
  );
  const mac = createHmac("sha256", secret()).update(body).digest("base64url");
  return `${body}.${mac}`;
}

function readToken(token: string): string | null {
  const [body, mac] = token.split(".");
  if (!body || !mac) return null;
  const expected = createHmac("sha256", secret()).update(body).digest("base64url");
  const actual = Buffer.from(mac);
  const wanted = Buffer.from(expected);
  if (actual.length !== wanted.length || !timingSafeEqual(actual, wanted)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as {
      userId?: unknown;
      exp?: unknown;
    };
    if (typeof payload.userId !== "string" || typeof payload.exp !== "number") return null;
    if (payload.exp < Date.now()) return null;
    return payload.userId;
  } catch {
    return null;
  }
}

export function sessionCookie(userId: string): string {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${cookieName}=${sign(userId)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=2592000${secure}`;
}

export function clearSessionCookie(): string {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${cookieName}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0${secure}`;
}

export async function accountFromRequest(request: Request): Promise<PublicAccount | null> {
  const header = request.headers.get("cookie") ?? "";
  const pair = header.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${cookieName}=`));
  if (!pair) return null;
  const userId = readToken(decodeURIComponent(pair.slice(cookieName.length + 1)));
  if (!userId) return null;
  return findAccount(userId);
}

export async function requireAccount(request: Request): Promise<PublicAccount> {
  try {
    const account = await accountFromRequest(request);
    if (!account) throw new LedgerError(401, "Create an account or log in to continue.");
    return account;
  } catch (error) {
    if (error instanceof LedgerError) throw error;
    throw new LedgerError(500, error instanceof Error ? error.message : "Sign-in is unavailable.");
  }
}

export function jsonWithCookie(body: unknown, cookie: string, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json",
      "set-cookie": cookie,
    },
  });
}
