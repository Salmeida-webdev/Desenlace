import { allowed, currentUser, db, fail, json } from "../../../lib/server";

export async function POST(request: Request) {
  const user = await currentUser(request);
  if (!allowed(user, ["agent", "supervisor", "admin"])) return fail("As sugestões ficam disponíveis para a equipe.", user ? 403 : 401);
  const payload = await request.json().catch(() => ({})) as { subject?: string; description?: string };
  const text = `${payload.subject ?? ""} ${payload.description ?? ""}`.toLowerCase();
  const rules: Array<{ category: string; words: string[] }> = [
    { category: "Acesso e conta", words: ["login", "senha", "acesso", "entrar", "autenticação", "código", "bloqueado"] },
    { category: "Cobrança", words: ["cobrança", "cobrado", "fatura", "nota fiscal", "cartão", "pagamento", "duplicado"] },
    { category: "Integrações", words: ["integração", "webhook", "sincronização", "sincronizar", "api", "conectar"] },
    { category: "Dados e segurança", words: ["exportação", "dados", "privacidade", "acesso ao relatório", "segurança", "exportar"] },
    { category: "Produto e uso", words: ["notificação", "convite", "configuração", "campo", "relatório", "editar"] },
  ];
  const ranked = rules.map((rule) => ({ ...rule, score: rule.words.reduce((sum, word) => sum + (text.includes(word) ? 1 : 0), 0) })).sort((a, b) => b.score - a.score);
  const category = ranked[0]?.score ? ranked[0].category : "Outros";
  const critical = ["indisponível", "parado", "toda a equipe", "bloqueio total", "vazamento", "fraude"].some((word) => text.includes(word));
  const high = ["duplicado", "não consigo", "interrompeu", "urgente", "erro geral"].some((word) => text.includes(word));
  const priority = critical ? "critica" : high ? "alta" : "normal";
  const articles = (await db().prepare("SELECT id,title,summary,category,keywords,image_url FROM articles").all()).results as Array<Record<string, string>>;
  const related = articles.map((article) => {
    const words = `${article.title} ${article.category} ${article.keywords}`.toLowerCase().split(/[^a-zá-ú0-9]+/).filter((word) => word.length > 3);
    const score = words.reduce((sum, word) => sum + (text.includes(word) ? 1 : 0), article.category === category ? 2 : 0);
    return { ...article, score };
  }).filter((article) => article.score > 0).sort((a, b) => b.score - a.score).slice(0, 3);
  const drafts: Record<string, string> = {
    "Acesso e conta": "Olá! Vamos ajudar a recuperar o acesso. Para começar, confirme o e-mail vinculado à conta e o horário da última tentativa. Não envie sua senha ou códigos de autenticação por aqui.",
    "Cobrança": "Olá! Vamos conferir o lançamento com você. Envie o protocolo da fatura e a data em que a cobrança apareceu; não compartilhe o número completo do cartão.",
    "Integrações": "Olá! Vamos investigar a conexão. Se possível, informe o nome da integração e o horário do último evento recebido. Não envie chaves secretas ou tokens de acesso.",
    "Dados e segurança": "Olá! Vamos analisar o acesso aos dados com cuidado. Informe o período e o tipo de registro afetado, sem anexar informações pessoais que não sejam necessárias.",
    "Produto e uso": "Olá! Obrigado por detalhar o que aconteceu. Vamos reproduzir o fluxo e confirmar a melhor orientação para sua equipe.",
    "Outros": "Olá! Recebemos sua solicitação e vamos encaminhar para a equipe adequada. Se tiver algum detalhe adicional, responda por este chamado.",
  };
  return json({ category, priority, confidence: ranked[0]?.score ? Math.min(0.96, 0.58 + ranked[0].score * 0.08) : 0.42, reply: drafts[category], relatedArticles: related.map(({ id, title, summary, category, image_url }) => ({ id, title, summary, category, imageUrl: image_url })) });
}
