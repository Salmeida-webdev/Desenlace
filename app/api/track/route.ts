import { db, fail, json } from "../../../lib/server";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const protocol = (url.searchParams.get("protocol") ?? "").trim().toUpperCase();
  const email = (url.searchParams.get("email") ?? "").trim().toLowerCase();
  if (!/^DES-\d{6}$/.test(protocol) || !email.includes("@")) return fail("Informe o protocolo e o e-mail usados na abertura.");
  const ticket = await db().prepare(`
    SELECT t.protocol,t.subject,t.category,t.priority,t.status,t.created_at,t.updated_at,t.due_at,c.name AS customer_name
    FROM tickets t JOIN users c ON c.id=t.customer_id
    WHERE t.protocol=? AND LOWER(c.email)=? LIMIT 1
  `).bind(protocol, email).first<Record<string, unknown>>();
  if (!ticket) return fail("Não encontramos um chamado com esses dados.", 404);
  const messages = await db().prepare(`SELECT m.body,m.created_at,u.name AS author_name FROM messages m JOIN users u ON u.id=m.author_id JOIN tickets t ON t.id=m.ticket_id WHERE t.protocol=? AND m.visibility='public' ORDER BY m.created_at`).bind(protocol).all();
  const events = await db().prepare(`SELECT e.event_type,e.from_value,e.to_value,e.created_at FROM ticket_events e JOIN tickets t ON t.id=e.ticket_id WHERE t.protocol=? AND e.event_type IN ('status','abertura') ORDER BY e.created_at`).bind(protocol).all();
  return json({ ticket, messages: messages.results ?? [], events: events.results ?? [] });
}
