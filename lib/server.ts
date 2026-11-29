import { env } from "cloudflare:workers";

export type Role = "customer" | "agent" | "supervisor" | "admin";
export type DemoUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
  team: string;
  avatar: string;
};

export const db = () => env.DB;
export const bucket = () => env.BUCKET;

export function json(data: unknown, status = 200, headers?: HeadersInit) {
  return Response.json(data, { status, headers });
}

export function fail(message: string, status = 400) {
  return json({ error: message }, status);
}

export function newId(prefix = "id") {
  return `${prefix}_${crypto.randomUUID()}`;
}

export async function digest(value: string) {
  const bytes = new TextEncoder().encode(value);
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function cookieValue(request: Request, name: string) {
  const cookie = request.headers.get("cookie") ?? "";
  const item = cookie.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${name}=`));
  return item ? decodeURIComponent(item.slice(name.length + 1)) : null;
}

export async function currentUser(request: Request): Promise<DemoUser | null> {
  const token = cookieValue(request, "desenlace_session");
  if (!token) return null;
  const tokenHash = await digest(token);
  const row = await db().prepare(`
    SELECT u.id, u.name, u.email, u.role, u.team, u.avatar
    FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.id = ? AND s.expires_at > ?
    LIMIT 1
  `).bind(tokenHash, new Date().toISOString()).first<DemoUser>();
  return row ?? null;
}

export function allowed(user: DemoUser | null, roles: Role[]) {
  return Boolean(user && roles.includes(user.role));
}

export function sessionCookie(token: string, maxAge: number) {
  return `desenlace_session=${encodeURIComponent(token)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}

export function clearSessionCookie() {
  return "desenlace_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0";
}

export function safeFileName(value: string) {
  return value.normalize("NFKC").replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 90) || "arquivo";
}

export function statusLabel(status: string) {
  const labels: Record<string, string> = {
    novo: "Novo",
    em_triagem: "Em triagem",
    em_atendimento: "Em atendimento",
    aguardando_cliente: "Aguardando cliente",
    resolvido: "Resolvido",
    encerrado: "Encerrado",
  };
  return labels[status] ?? status;
}

export function priorityLabel(priority: string) {
  const labels: Record<string, string> = { critica: "Crítica", alta: "Alta", normal: "Normal", baixa: "Baixa" };
  return labels[priority] ?? priority;
}
