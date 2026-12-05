import { clearSessionCookie, jsonWithCookie } from "@/server/session";

export async function POST() {
  return jsonWithCookie({ ok: true }, clearSessionCookie());
}
