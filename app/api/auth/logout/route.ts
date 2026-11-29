import { clearSessionCookie, cookieValue, db, digest, json } from "../../../../lib/server";

export async function POST(request: Request) {
  const token = cookieValue(request, "desenlace_session");
  if (token) await db().prepare("DELETE FROM sessions WHERE id = ?").bind(await digest(token)).run();
  return json({ ok: true }, 200, { "Set-Cookie": clearSessionCookie() });
}
