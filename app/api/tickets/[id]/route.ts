import { allowed, currentUser, db, fail, json, newId } from "../../../../lib/server";

const states = ["novo", "em_triagem", "em_atendimento", "aguardando_cliente", "resolvido", "encerrado"];
const priorities = ["critica", "alta", "normal", "baixa"];
const categories = ["Acesso e conta", "Cobrança", "Integrações", "Produto e uso", "Dados e segurança", "Outros"];
const transitions: Record<string, string[]> = {
  novo: ["em_triagem", "em_atendimento", "resolvido"],
  em_triagem: ["em_atendimento", "aguardando_cliente", "resolvido"],
  em_atendimento: ["aguardando_cliente", "resolvido", "em_triagem"],
  aguardando_cliente: ["em_atendimento", "resolvido"],
  resolvido: ["encerrado", "em_atendimento"],
  encerrado: [],
};

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await currentUser(request);
  if (!user) return fail("Entre para consultar este chamado.", 401);
  const { id } = await context.params;
  const ticket = await db().prepare(`
    SELECT t.*, c.name AS customer_name, c.email AS customer_email, c.avatar AS customer_avatar,
      a.name AS assignee_name, a.avatar AS assignee_avatar
    FROM tickets t JOIN users c ON c.id=t.customer_id
    LEFT JOIN users a ON a.id=t.assigned_to WHERE t.id=?
  `).bind(id).first<Record<string, unknown>>();
  if (!ticket) return fail("Chamado não encontrado.", 404);
  if (user.role === "customer" && ticket.customer_id !== user.id) return fail("Este chamado pertence a outro perfil cliente.", 403);
  const isCustomer = user.role === "customer";
  const [messageRows, eventRows, attachmentRows, teamRows] = await Promise.all([
    db().prepare(`SELECT m.*, u.name AS author_name, u.role AS author_role, u.avatar AS author_avatar FROM messages m JOIN users u ON u.id=m.author_id WHERE m.ticket_id=? ${isCustomer ? "AND m.visibility='public'" : ""} ORDER BY m.created_at`).bind(id).all(),
    db().prepare(`SELECT e.*, u.name AS author_name, u.role AS author_role FROM ticket_events e JOIN users u ON u.id=e.author_id WHERE e.ticket_id=? ${isCustomer ? "AND e.event_type IN ('status','abertura','priority','categoria')" : ""} ORDER BY e.created_at`).bind(id).all(),
    db().prepare("SELECT id,file_name,content_type,size,created_at FROM attachments WHERE ticket_id=? ORDER BY created_at").bind(id).all(),
    isCustomer ? Promise.resolve({ results: [] }) : db().prepare("SELECT id,name,role,team,avatar FROM users WHERE role IN ('agent','supervisor','admin') ORDER BY team,name").all(),
  ]);
  const rating = await db().prepare("SELECT rating,comment,created_at FROM satisfaction WHERE ticket_id=?").bind(id).first();
  return json({ ticket, messages: messageRows.results ?? [], events: eventRows.results ?? [], attachments: attachmentRows.results ?? [], teamMembers: teamRows.results ?? [], satisfaction: rating ?? null });
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await currentUser(request);
  if (!allowed(user, ["agent", "supervisor", "admin"])) return fail("Seu perfil não pode alterar o chamado.", user ? 403 : 401);
  const { id } = await context.params;
  const payload = await request.json().catch(() => ({})) as {
    status?: string; priority?: string; category?: string; assignedTo?: string | null;
    team?: string; reason?: string;
  };
  const current = await db().prepare("SELECT * FROM tickets WHERE id=?").bind(id).first<Record<string, unknown>>();
  if (!current) return fail("Chamado não encontrado.", 404);
  if (current.status === "encerrado" && payload.status !== undefined && payload.status !== "encerrado") return fail("Chamados encerrados não podem ser reabertos.", 409);
  const events: D1PreparedStatement[] = [];
  const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
  const log = (type: string, from: unknown, to: unknown, reason?: string) => events.push(
    db().prepare("INSERT INTO ticket_events (id,ticket_id,author_id,event_type,from_value,to_value,reason,created_at) VALUES (?,?,?,?,?,?,?,?)")
      .bind(newId("event"), id, user!.id, type, from == null ? null : String(from), to == null ? null : String(to), reason ?? null, new Date().toISOString()),
  );

  if (payload.status !== undefined) {
    if (!states.includes(payload.status)) return fail("Status inválido.");
    if (payload.status !== current.status && !(transitions[String(current.status)] ?? []).includes(payload.status)) return fail("Essa mudança de status não faz parte do fluxo permitido.", 409);
    if (payload.status !== current.status) {
      updates.status = payload.status;
      if (payload.status === "resolvido") updates.resolved_at = new Date().toISOString();
      if (payload.status === "encerrado") updates.closed_at = new Date().toISOString();
      if (payload.status === "em_atendimento" && current.status === "resolvido") updates.resolved_at = null;
      log("status", current.status, payload.status, payload.reason);
    }
  }
  if (payload.priority !== undefined) {
    if (!priorities.includes(payload.priority)) return fail("Prioridade inválida.");
    if (payload.priority !== current.priority) { updates.priority = payload.priority; log("priority", current.priority, payload.priority, payload.reason); }
  }
  if (payload.category !== undefined) {
    if (!categories.includes(payload.category)) return fail("Categoria inválida.");
    if (payload.category !== current.category) { updates.category = payload.category; log("categoria", current.category, payload.category, payload.reason); }
  }
  if (payload.assignedTo !== undefined) {
    const newAssignee = payload.assignedTo || null;
    if (newAssignee && !(await db().prepare("SELECT id FROM users WHERE id=? AND role IN ('agent','supervisor','admin')").bind(newAssignee).first())) return fail("Responsável inválido.");
    if (newAssignee !== (current.assigned_to as string | null)) {
      if (newAssignee && String(payload.reason ?? "").trim().length < 8) return fail("Informe uma justificativa de pelo menos 8 caracteres para reatribuir.");
      updates.assigned_to = newAssignee;
      log("atribuicao", current.assigned_to, newAssignee, payload.reason);
    }
  }
  if (payload.team !== undefined) {
    const allowedTeams = ["Experiência", "Integrações", "Administração", "Atendimento geral"];
    if (!allowedTeams.includes(payload.team)) return fail("Equipe inválida.");
    if (payload.team !== current.team) { updates.team = payload.team; log("equipe", current.team, payload.team, payload.reason); }
  }

  if (updates.priority || updates.category) {
    const category = String(updates.category ?? current.category);
    const priority = String(updates.priority ?? current.priority);
    const sla = await db().prepare("SELECT resolution_minutes FROM sla_rules WHERE category=? AND priority=?").bind(category, priority).first<{ resolution_minutes: number }>();
    updates.due_at = new Date(Date.now() + (sla?.resolution_minutes ?? 1440) * 60_000).toISOString();
  }
  const keys = Object.keys(updates);
  const assignments = keys.map((key) => `${key}=?`).join(", ");
  const updateStatement = db().prepare(`UPDATE tickets SET ${assignments} WHERE id=?`).bind(...keys.map((key) => updates[key]), id);
  await db().batch([updateStatement, ...events]);
  const updated = await db().prepare("SELECT * FROM tickets WHERE id=?").bind(id).first();
  return json({ ticket: updated, savedEvents: events.length });
}
