import { currentUser, db, fail, json, newId } from "../../../../../lib/server";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await currentUser(request);
  if (!user) return fail("Entre para avaliar o atendimento.", 401);
  if (user.role !== "customer") return fail("A avaliação fica disponível no perfil cliente.", 403);
  const { id } = await context.params;
  const ticket = await db().prepare("SELECT id,customer_id,status FROM tickets WHERE id=?").bind(id).first<{ id: string; customer_id: string; status: string }>();
  if (!ticket || ticket.customer_id !== user.id) return fail("Chamado não encontrado para este perfil cliente.", 404);
  if (!["resolvido", "encerrado"].includes(ticket.status)) return fail("A pesquisa aparece após a resolução do chamado.", 409);
  const payload = await request.json().catch(() => ({})) as { rating?: number; comment?: string };
  const rating = Number(payload.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return fail("Escolha uma nota entre 1 e 5.");
  const existing = await db().prepare("SELECT id FROM satisfaction WHERE ticket_id=?").bind(id).first<{ id: string }>();
  if (existing) {
    await db().prepare("UPDATE satisfaction SET rating=?,comment=?,created_at=? WHERE ticket_id=?").bind(rating, String(payload.comment ?? "").trim().slice(0, 700), new Date().toISOString(), id).run();
  } else {
    await db().prepare("INSERT INTO satisfaction (id,ticket_id,customer_id,rating,comment) VALUES (?,?,?,?,?)").bind(newId("sat"), id, user.id, rating, String(payload.comment ?? "").trim().slice(0, 700)).run();
  }
  return json({ ok: true, rating });
}
