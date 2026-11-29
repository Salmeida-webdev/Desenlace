import { allowed, bucket, currentUser, db, fail, json, newId, safeFileName } from "../../../../../lib/server";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await currentUser(request);
  if (!user) return fail("Entre para responder ao chamado.", 401);
  const { id } = await context.params;
  const ticket = await db().prepare("SELECT id,customer_id,status,first_response_at FROM tickets WHERE id=?").bind(id).first<Record<string, unknown>>();
  if (!ticket) return fail("Chamado não encontrado.", 404);
  const isSupport = allowed(user, ["agent", "supervisor", "admin"]);
  if (!isSupport && ticket.customer_id !== user.id) return fail("Este chamado pertence a outro perfil cliente.", 403);
  if (ticket.status === "encerrado") return fail("Este chamado está encerrado. Abra outro para continuar a conversa.", 409);
  let body = "";
  let visibility = "public";
  let files: File[] = [];
  if (request.headers.get("content-type")?.includes("multipart/form-data")) {
    const form = await request.formData();
    body = String(form.get("body") ?? "").trim();
    visibility = String(form.get("visibility") ?? "public");
    files = form.getAll("files").filter((item): item is File => item instanceof File && item.size > 0);
  } else {
    const payload = await request.json().catch(() => ({})) as { body?: string; visibility?: string };
    body = String(payload.body ?? "").trim();
    visibility = payload.visibility ?? "public";
  }
  if (body.length < 1 || body.length > 4000) return fail("A mensagem deve ter entre 1 e 4.000 caracteres.");
  if (!isSupport) visibility = "public";
  if (!isSupport && ticket.status !== "aguardando_cliente" && ticket.status !== "em_atendimento") return fail("O cliente só pode responder enquanto o chamado está em atendimento ou aguardando resposta.", 409);
  if (files.length > 5 || files.reduce((sum, file) => sum + file.size, 0) > 20 * 1024 * 1024) return fail("Anexe até 5 arquivos, com no máximo 20 MB no total.");

  const messageId = newId("message");
  const now = new Date().toISOString();
  const statements: D1PreparedStatement[] = [
    db().prepare("INSERT INTO messages (id,ticket_id,author_id,body,visibility,created_at) VALUES (?,?,?,?,?,?)").bind(messageId, id, user.id, body, visibility, now),
    db().prepare("INSERT INTO ticket_events (id,ticket_id,author_id,event_type,to_value,created_at) VALUES (?,?,?,?,?,?)").bind(newId("event"), id, user.id, visibility === "internal" ? "nota_interna" : "mensagem", visibility === "internal" ? "Nota interna adicionada" : "Resposta enviada", now),
  ];
  const uploaded: string[] = [];
  try {
    if (isSupport && visibility === "public" && !ticket.first_response_at) {
      statements.push(db().prepare("UPDATE tickets SET first_response_at=?,updated_at=? WHERE id=?").bind(now, now, id));
    } else {
      statements.push(db().prepare("UPDATE tickets SET updated_at=? WHERE id=?").bind(now, id));
    }
    if (!isSupport && ticket.status === "aguardando_cliente") {
      statements.push(db().prepare("UPDATE tickets SET status='em_atendimento',updated_at=? WHERE id=?").bind(now, id));
      statements.push(db().prepare("INSERT INTO ticket_events (id,ticket_id,author_id,event_type,from_value,to_value,created_at) VALUES (?,?,?,?,?,?,?)").bind(newId("event"), id, user.id, "status", "aguardando_cliente", "em_atendimento", now));
    }
    for (const file of files) {
      if (file.size > 10 * 1024 * 1024) throw new Error("Cada arquivo deve ter no máximo 10 MB.");
      const objectKey = `tickets/${id}/${crypto.randomUUID()}-${safeFileName(file.name)}`;
      await bucket().put(objectKey, file.stream(), { httpMetadata: { contentType: file.type || "application/octet-stream" } });
      uploaded.push(objectKey);
      statements.push(db().prepare("INSERT INTO attachments (id,ticket_id,message_id,file_name,content_type,size,object_key,created_at) VALUES (?,?,?,?,?,?,?,?)").bind(newId("file"), id, messageId, file.name.slice(0, 180), file.type || "application/octet-stream", file.size, objectKey, now));
    }
    await db().batch(statements);
    return json({ ok: true, messageId }, 201);
  } catch (error) {
    for (const key of uploaded) await bucket().delete(key).catch(() => undefined);
    return fail(error instanceof Error ? error.message : "Não foi possível enviar a mensagem.", 500);
  }
}
