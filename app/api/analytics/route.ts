import { allowed, currentUser, db, fail, json } from "../../../lib/server";

export async function GET(request: Request) {
  const user = await currentUser(request);
  if (!allowed(user, ["agent", "supervisor", "admin"])) return fail("Indicadores disponíveis para a equipe.", user ? 403 : 401);
  const url = new URL(request.url);
  const days = Math.min(Math.max(Number(url.searchParams.get("days") ?? 30), 7), 365);
  const category = url.searchParams.get("category") ?? "";
  const team = url.searchParams.get("team") ?? "";
  const since = new Date(Date.now() - days * 86_400_000).toISOString();
  const conditions = ["created_at >= ?"];
  const bindings: string[] = [since];
  if (category) { conditions.push("category = ?"); bindings.push(category); }
  if (team) { conditions.push("team = ?"); bindings.push(team); }
  const tickets = (await db().prepare(`SELECT id,status,priority,category,team,created_at,due_at,first_response_at,resolved_at FROM tickets WHERE ${conditions.join(" AND ")}`).bind(...bindings).all()).results as Record<string, string>[];
  const satisfactionRows = (await db().prepare(`
    SELECT s.rating FROM satisfaction s JOIN tickets t ON t.id=s.ticket_id
    WHERE ${conditions.map((condition) => condition.replaceAll("created_at", "t.created_at").replaceAll("category", "t.category").replaceAll("team", "t.team")).join(" AND ")}
  `).bind(...bindings).all()).results as { rating: number }[];
  const statusMap = new Map<string, number>();
  const categoryMap = new Map<string, number>();
  const trendMap = new Map<string, { total: number; onTime: number }>();
  let onTime = 0; let late = 0; let paused = 0; let firstResponseTotal = 0; let firstResponseCount = 0;
  const now = Date.now();
  for (const ticket of tickets) {
    statusMap.set(ticket.status, (statusMap.get(ticket.status) ?? 0) + 1);
    categoryMap.set(ticket.category, (categoryMap.get(ticket.category) ?? 0) + 1);
    const checkpoint = ticket.resolved_at ? Date.parse(ticket.resolved_at) : now;
    if (ticket.status === "aguardando_cliente") paused++;
    else if (checkpoint <= Date.parse(ticket.due_at)) onTime++;
    else late++;
    if (ticket.first_response_at) {
      firstResponseTotal += Math.max(0, Date.parse(ticket.first_response_at) - Date.parse(ticket.created_at)) / 60_000;
      firstResponseCount++;
    }
    const day = ticket.created_at.slice(0, 10);
    const item = trendMap.get(day) ?? { total: 0, onTime: 0 };
    item.total++;
    if (ticket.status === "aguardando_cliente" || checkpoint <= Date.parse(ticket.due_at)) item.onTime++;
    trendMap.set(day, item);
  }
  const categories = Array.from(categoryMap, ([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
  const statuses = Array.from(statusMap, ([name, value]) => ({ name, value }));
  const trend = Array.from(trendMap, ([date, value]) => ({ date, ...value })).sort((a, b) => a.date.localeCompare(b.date)).slice(-14);
  const avgRating = satisfactionRows.length ? satisfactionRows.reduce((sum, row) => sum + row.rating, 0) / satisfactionRows.length : 0;
  return json({
    filters: { days, category: category || null, team: team || null },
    summary: {
      total: tickets.length,
      onTime,
      late,
      paused,
      onTimeRate: tickets.length ? Math.round(onTime / Math.max(1, onTime + late) * 100) : 0,
      firstResponseMinutes: firstResponseCount ? Math.round(firstResponseTotal / firstResponseCount) : 0,
      averageSatisfaction: Number(avgRating.toFixed(1)),
      satisfactionCount: satisfactionRows.length,
    },
    categories,
    statuses,
    trend,
  });
}
