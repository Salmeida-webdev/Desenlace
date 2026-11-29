import { bucket, currentUser, db, fail, json, newId, safeFileName } from "../../../lib/server";

const categories = ["Acesso e conta", "Cobrança", "Integrações", "Produto e uso", "Dados e segurança", "Outros"];
const priorities = ["critica", "alta", "normal", "baixa"];

export async function GET(request: Request) {
  const user = await currentUser(request);
  if (!user) return fail("Entre em um perfil para consultar os chamados.", 401);
  const url = new URL(request.url);
  const where: string[] = [];
  const bindings: unknown[] = [];
  if (user.role === "customer") { where.push("t.customer_id = ?"); bindings.push(user.id); }
  for (const [key, column] of [["status", "t.status"], ["category", "t.category"], ["priority", "t.priority"], ["team", "t.team"]] as const) {
    const value = url.searchParams.get(key);
    if (value) { where.push(`${column} = ?`); bindings.push(value); }
  }
  const search = url.searchParams.get("q")?.trim();
  if (search) {
    where.push("(t.subject LIKE ? OR t.protocol LIKE ? OR c.name LIKE ?)");
    const pattern = `%${search}%`;
    bindings.push(pattern, pattern, pattern);
  }
  const rows = await db().prepare(`
    SELECT t.*, c.name AS customer_name, c.avatar AS customer_avatar,
      a.name AS assignee_name, a.avatar AS assignee_avatar,
      (SELECT COUNT(*) FROM messages m WHERE m.ticket_id=t.id AND m.visibility='public') AS message_count,
      (SELECT COUNT(*) FROM attachments x WHERE x.ticket_id=t.id) AS attachment_count
    FROM tickets t
    JOIN users c ON c.id=t.customer_id
    LEFT JOIN users a ON a.id=t.assigned_to
    ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
    ORDER BY CASE t.priority WHEN 'critica' THEN 0 WHEN 'alta' THEN 1 WHEN 'normal' THEN 2 ELSE 3 END,
      CASE t.status WHEN 'novo' THEN 0 WHEN 'em_triagem' THEN 1 WHEN 'em_atendimento' THEN 2 ELSE 3 END,
      t.due_at ASC
    LIMIT 120
  `).bind(...bindings).all();
  return json({ tickets: rows.results ?? [] });
}

export async function POST(request: Request) {
  const user = await currentUser(request);
  if (!user) return fail("Entre em um perfil para abrir um chamado.", 401);
  if (user.role !== "customer") return fail("A abertura de chamados pelo portal está disponível no perfil cliente.", 403);
  const form = await request.formData();
  const subject = String(form.get("subject") ?? "").trim();
  const description = String(form.get("description") ?? "").trim();
  const category = String(form.get("category") ?? "");
  if (subject.length < 6 || subject.length > 140) return fail("O assunto precisa ter entre 6 e 140 caracteres.");
  if (description.length < 20 || description.length > 4000) return fail("Descreva a solicitação com pelo menos 20 caracteres.");
  if (!categories.includes(category)) return fail("Selecione uma categoria válida.");
  const id = newId("ticket");
  const protocol = `DES-${String(Date.now()).slice(-6)}`;
  const priority = priorities.includes(String(form.get("priority"))) ? String(form.get("priority")) : "normal";
  const sla = await db().prepare(`SELECT resolution_minutes FROM sla_rules WHERE category=? AND priority=?`).bind(category, priority).first<{ resolution_minutes: number }>();
  const now = new Date();
  const dueAt = new Date(now.getTime() + (sla?.resolution_minutes ?? 1440) * 60_000).toISOString();
  const batch: D1PreparedStatement[] = [
    db().prepare(`INSERT INTO tickets (id,protocol,customer_id,subject,description,category,priority,status,team,created_at,updated_at,due_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`).bind(id, protocol, user.id, subject, description, category, priority, "novo", "Atendimento geral", now.toISOString(), now.toISOString(), dueAt),
    db().prepare(`INSERT INTO ticket_events (id,ticket_id,author_id,event_type,to_value,reason,created_at) VALUES (?,?,?,?,?,?,?)`).bind(newId("event"), id, user.id, "abertura", "novo", "Chamado aberto pelo portal do cliente", now.toISOString()),
  ];
  const files = form.getAll("files").filter((item): item is File => item instanceof File && item.size > 0);
  const totalSize = files.reduce((sum, file) => sum + file.size, 0);
  if (files.length > 5 || totalSize > 20 * 1024 * 1024) return fail("Anexe até 5 arquivos, com no máximo 20 MB no total.");
  const uploaded: string[] = [];
  try {
    for (const file of files) {
      if (file.size > 10 * 1024 * 1024) throw new Error("Cada arquivo deve ter no máximo 10 MB.");
      const objectKey = `tickets/${id}/${crypto.randomUUID()}-${safeFileName(file.name)}`;
      await bucket().put(objectKey, file.stream(), { httpMetadata: { contentType: file.type || "application/octet-stream" } });
      uploaded.push(objectKey);
      batch.push(db().prepare(`INSERT INTO attachments (id,ticket_id,file_name,content_type,size,object_key,created_at) VALUES (?,?,?,?,?,?,?)`).bind(newId("file"), id, file.name.slice(0, 180), file.type || "application/octet-stream", file.size, objectKey, now.toISOString()));
    }
    await db().batch(batch);
    return json({ ticket: { id, protocol, subject, category, priority, status: "novo", due_at: dueAt } }, 201);
  } catch (error) {
    for (const key of uploaded) await bucket().delete(key).catch(() => undefined);
    return fail(error instanceof Error ? error.message : "Não foi possível registrar o chamado.", 500);
  }
}
