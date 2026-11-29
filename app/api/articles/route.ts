import { db, json } from "../../../lib/server";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const term = (url.searchParams.get("q") ?? "").trim();
  const category = url.searchParams.get("category") ?? "";
  const rows = await db().prepare(`
    SELECT id,title,summary,content,category,image_url,keywords,reading_minutes
    FROM articles
    WHERE (?='' OR category=?)
      AND (?='' OR title LIKE ? OR summary LIKE ? OR keywords LIKE ? OR content LIKE ?)
    ORDER BY category,title
    LIMIT 30
  `).bind(category, category, term, `%${term}%`, `%${term}%`, `%${term}%`, `%${term}%`).all();
  return json({ articles: rows.results ?? [] });
}
