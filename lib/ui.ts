export type Role = "customer" | "agent" | "supervisor" | "admin";
export type Profile = { id: string; name: string; email: string; role: Role; team: string; avatar: string };
export type Ticket = {
  id: string; protocol: string; customer_id: string; customer_name: string; customer_email?: string; customer_avatar: string;
  subject: string; description: string; category: string; priority: string; status: string;
  assigned_to: string | null; assignee_name: string | null; assignee_avatar: string | null;
  team: string; created_at: string; updated_at: string; due_at: string; first_response_at: string | null;
  resolved_at: string | null; closed_at: string | null; message_count: number; attachment_count: number;
};
export type Message = { id: string; ticket_id: string; author_id: string; author_name: string; author_role: Role; author_avatar: string; body: string; visibility: string; created_at: string };
export type TicketEvent = { id: string; event_type: string; from_value: string | null; to_value: string | null; reason: string | null; author_name: string; author_role: Role; created_at: string };
export type Attachment = { id: string; file_name: string; content_type: string; size: number; created_at: string };
export type Article = { id: string; title: string; summary: string; content: string; category: string; image_url: string; keywords: string; reading_minutes: number };
export type TicketDetail = { ticket: Ticket; messages: Message[]; events: TicketEvent[]; attachments: Attachment[]; teamMembers: Profile[]; satisfaction: { rating: number; comment: string; created_at: string } | null };
export type Analytics = {
  filters: { days: number; category: string | null; team: string | null };
  summary: { total: number; onTime: number; late: number; paused: number; onTimeRate: number; firstResponseMinutes: number; averageSatisfaction: number; satisfactionCount: number };
  categories: Array<{ name: string; value: number }>;
  statuses: Array<{ name: string; value: number }>;
  trend: Array<{ date: string; total: number; onTime: number }>;
};

export const roles: Record<Role, { label: string; title: string; description: string }> = {
  customer: { label: "Cliente", title: "Acompanhe suas solicitações", description: "Abra um chamado, veja as atualizações e avalie o atendimento." },
  agent: { label: "Atendente", title: "Sua fila de atendimento", description: "Faça a triagem, acompanhe os prazos e registre cada resposta." },
  supervisor: { label: "Supervisora", title: "Visão da operação", description: "Acompanhe a equipe, distribua a fila e observe os alertas." },
  admin: { label: "Administradora", title: "Gestão completa", description: "Configure SLAs e acompanhe todos os indicadores do suporte." },
};

export const statuses = [
  { id: "novo", label: "Novo" },
  { id: "em_triagem", label: "Em triagem" },
  { id: "em_atendimento", label: "Em atendimento" },
  { id: "aguardando_cliente", label: "Aguardando cliente" },
  { id: "resolvido", label: "Resolvido" },
  { id: "encerrado", label: "Encerrado" },
];
export const priorities = [
  { id: "critica", label: "Crítica" },
  { id: "alta", label: "Alta" },
  { id: "normal", label: "Normal" },
  { id: "baixa", label: "Baixa" },
];
export const categories = ["Acesso e conta", "Cobrança", "Integrações", "Produto e uso", "Dados e segurança", "Outros"];
export const teams = ["Experiência", "Integrações", "Administração", "Atendimento geral"];
export const avatarTones = ["tone-plum", "tone-amber", "tone-mint", "tone-blue", "tone-rose", "tone-olive"];

export function statusName(value: string) { return statuses.find((item) => item.id === value)?.label ?? value; }
export function priorityName(value: string) { return priorities.find((item) => item.id === value)?.label ?? value; }
export function initials(name = "") { return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "D"; }
export function timeLabel(value?: string | null) {
  if (!value) return "—";
  const diff = Date.now() - Date.parse(value);
  const minutes = Math.floor(Math.max(0, diff) / 60_000);
  if (minutes < 1) return "agora";
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h`;
  const days = Math.floor(hours / 24);
  return `${days} d`;
}
export function dateLabel(value?: string | null) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(value));
}
export function slaState(ticket: Pick<Ticket, "status" | "due_at">) {
  if (ticket.status === "aguardando_cliente") return { label: "Pausado", className: "sla-paused" };
  if (["resolvido", "encerrado"].includes(ticket.status)) return { label: "Concluído", className: "sla-done" };
  const remaining = Date.parse(ticket.due_at) - Date.now();
  if (remaining < 0) return { label: `Atrasado ${timeLabel(new Date(Date.now() + remaining).toISOString())}`, className: "sla-late" };
  const hours = remaining / 3_600_000;
  return { label: hours < 3 ? `Vence em ${timeLabel(new Date(Date.now() - remaining).toISOString())}` : `No prazo · ${hours < 24 ? `${Math.floor(hours)} h` : `${Math.floor(hours / 24)} d`}`, className: hours < 3 ? "sla-soon" : "sla-ok" };
}
export function idleLabel(value: string) {
  const minutes = Math.max(0, Math.floor((Date.now() - Date.parse(value)) / 60_000));
  if (minutes < 60) return `${minutes} min sem atualização`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h sem atualização`;
  return `${Math.floor(hours / 24)} d sem atualização`;
}
