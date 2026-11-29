import { allowed, bucket, currentUser, db, fail } from "../../../../lib/server";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await currentUser(request);
  if (!user) return fail("Entre para baixar este arquivo.", 401);
  const { id } = await context.params;
  const attachment = await db().prepare(`SELECT a.*,t.customer_id FROM attachments a JOIN tickets t ON t.id=a.ticket_id WHERE a.id=?`).bind(id).first<Record<string, unknown>>();
  if (!attachment) return fail("Arquivo não encontrado.", 404);
  if (!allowed(user, ["agent", "supervisor", "admin"]) && attachment.customer_id !== user.id) return fail("Sem permissão para baixar este arquivo.", 403);
  const object = await bucket().get(String(attachment.object_key));
  if (!object) return fail("O arquivo não está mais disponível.", 404);
  return new Response(object.body, { headers: {
    "Content-Type": String(attachment.content_type ?? "application/octet-stream"),
    "Content-Length": String(attachment.size),
    "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(String(attachment.file_name))}`,
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  } });
}
