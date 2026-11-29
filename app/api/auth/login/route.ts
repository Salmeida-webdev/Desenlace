import { db, digest, fail, json, sessionCookie } from "../../../../lib/server";

export async function POST(request: Request) {
  const payload = await request.json().catch(() => ({})) as { userId?: string };
  if (!payload.userId) return fail("Escolha um perfil para continuar.");
  const user = await db().prepare("SELECT id FROM users WHERE id = ?").bind(payload.userId).first<{ id: string }>();
  if (!user) return fail("Esse perfil não existe.", 404);
  const token = crypto.randomUUID() + crypto.randomUUID();
  const tokenHash = await digest(token);
  const expiresAt = new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString();
  await db().prepare("INSERT INTO sessions (id,user_id,expires_at) VALUES (?,?,?)").bind(tokenHash, user.id, expiresAt).run();
  return json({ ok: true }, 200, { "Set-Cookie": sessionCookie(token, 12 * 60 * 60) });
}
