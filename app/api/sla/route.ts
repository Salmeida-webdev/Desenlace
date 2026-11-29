import { allowed, currentUser, db, fail, json } from "../../../lib/server";

export async function GET(request: Request) {
  const user = await currentUser(request);
  if (!allowed(user, ["agent", "supervisor", "admin"])) return fail("As regras de SLA são visíveis à equipe.", user ? 403 : 401);
  const rows = await db().prepare("SELECT * FROM sla_rules ORDER BY category, CASE priority WHEN 'critica' THEN 0 WHEN 'alta' THEN 1 WHEN 'normal' THEN 2 ELSE 3 END").all();
  return json({ rules: rows.results ?? [] });
}

export async function PATCH(request: Request) {
  const user = await currentUser(request);
  if (!allowed(user, ["admin"])) return fail("Somente o perfil administrador pode configurar SLAs.", user ? 403 : 401);
  const payload = await request.json().catch(() => ({})) as { id?: string; firstResponseMinutes?: number; resolutionMinutes?: number };
  if (!payload.id) return fail("Regra de SLA ausente.");
  const first = Number(payload.firstResponseMinutes);
  const resolution = Number(payload.resolutionMinutes);
  if (!Number.isInteger(first) || !Number.isInteger(resolution) || first < 15 || resolution < first || resolution > 10080) return fail("Defina tempos entre 15 minutos e 7 dias; a resolução deve ser maior que a primeira resposta.");
  const result = await db().prepare("UPDATE sla_rules SET first_response_minutes=?,resolution_minutes=?,updated_at=? WHERE id=?").bind(first, resolution, new Date().toISOString(), payload.id).run();
  if (!result.meta.changes) return fail("Regra não encontrada.", 404);
  return json({ ok: true });
}
