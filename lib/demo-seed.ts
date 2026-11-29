import { db } from "./server";

const stamp = (minutesFromNow: number) => new Date(Date.now() + minutesFromNow * 60_000).toISOString();

export async function ensureDemoData() {
  const database = db();
  const operations: D1PreparedStatement[] = [];
  const users = [
    ["cliente-ana", "Ana Beatriz Moreira", "ana@demo.desenlace.local", "customer", "Clientes", "AM"],
    ["cliente-caue", "Cauê Oliveira", "caue@demo.desenlace.local", "customer", "Clientes", "CO"],
    ["agente-marina", "Marina Duarte", "marina@demo.desenlace.local", "agent", "Experiência", "MD"],
    ["agente-igor", "Igor Nascimento", "igor@demo.desenlace.local", "agent", "Integrações", "IN"],
    ["supervisora-luiza", "Luiza Monteiro", "luiza@demo.desenlace.local", "supervisor", "Experiência", "LM"],
    ["admin-helena", "Helena Campos", "helena@demo.desenlace.local", "admin", "Administração", "HC"],
  ];
  for (const row of users) {
    operations.push(database.prepare(`INSERT OR IGNORE INTO users (id,name,email,role,team,avatar) VALUES (?,?,?,?,?,?)`).bind(...row));
  }

  const categories = ["Acesso e conta", "Cobrança", "Integrações", "Produto e uso", "Dados e segurança", "Outros"];
  const responseByPriority: Record<string, number> = { critica: 60, alta: 120, normal: 360, baixa: 720 };
  const resolutionByPriority: Record<string, number> = { critica: 360, alta: 720, normal: 1440, baixa: 2880 };
  for (const category of categories) {
    for (const priority of Object.keys(responseByPriority)) {
      operations.push(database.prepare(`
        INSERT OR IGNORE INTO sla_rules (id,category,priority,first_response_minutes,resolution_minutes)
        VALUES (?,?,?,?,?)
      `).bind(`${category.toLowerCase().replaceAll(" ", "-")}-${priority}`, category, priority, responseByPriority[priority], resolutionByPriority[priority]));
    }
  }

  const articles = [
    ["kb-acesso", "Recupere o acesso à sua área de trabalho", "Ajuste as credenciais e valide com segurança em poucos passos.", "Acesse a página de entrada, confirme o e-mail da conta e escolha ‘Esqueci minha senha’. Se não receber o link, confira o endereço cadastrado e a pasta de spam. Por segurança, os links expiram após 30 minutos. Se sua equipe usa autenticação em duas etapas, valide também o código do aplicativo autenticador.", "Acesso e conta", "/images/guide-access.webp", "login senha acesso autenticação conta código", 4],
    ["kb-cobranca", "Entenda uma cobrança ou nota fiscal", "Veja onde conferir ciclo, plano, impostos e documentos emitidos.", "No menu Financeiro, abra ‘Histórico de cobranças’ e selecione o período. Cada lançamento mostra o ciclo, o plano contratado e o documento fiscal associado. Se o valor não corresponder ao plano, envie o número da fatura e a data do lançamento; não inclua dados completos do cartão.", "Cobrança", "/images/guide-billing.webp", "fatura cobrança nota fiscal plano cartão pagamento", 5],
    ["kb-integracoes", "Conecte uma integração ao seu espaço", "Prepare permissões e teste a conexão sem interromper o fluxo da equipe.", "Abra Configurações > Integrações, escolha o serviço e confira as permissões solicitadas. Faça a conexão com uma conta administradora. Depois, envie um evento de teste e confirme se ele aparece no histórico. Para desconectar, remova o acesso também no serviço externo.", "Integrações", "/images/guide-integrations.webp", "integração conectar permissões webhook serviço sincronizar", 6],
    ["kb-dados", "Exporte seus dados com segurança", "Escolha o período e baixe uma cópia organizada do seu espaço.", "Em Configurações > Dados, selecione o intervalo e os tipos de registro. A exportação é preparada em segundo plano e aparece na área de downloads. O arquivo fica disponível por 24 horas. Revise permissões antes de compartilhar e mantenha uma cópia em local protegido.", "Dados e segurança", "/images/guide-data.webp", "exportar dados download relatório segurança privacidade", 5],
    ["kb-produto", "Organize notificações e preferências", "Personalize alertas sem perder atualizações importantes do espaço.", "Abra seu perfil e selecione Preferências. É possível ajustar avisos por e-mail, resumos semanais e notificações dentro do espaço. Alterações ficam salvas por usuário; as preferências de uma pessoa não mudam as da equipe.", "Produto e uso", "/images/guide-preferences.webp", "notificação preferências alerta perfil resumo", 3],
  ];
  for (const row of articles) {
    operations.push(database.prepare(`
      INSERT OR IGNORE INTO articles (id,title,summary,content,category,image_url,keywords,reading_minutes)
      VALUES (?,?,?,?,?,?,?,?)
    `).bind(...row));
  }

  const ticketRows = [
    ["t-26001", "DES-26001", "cliente-ana", "Não consigo acessar meu espaço de trabalho", "A senha foi redefinida, mas a tela volta para o início. Já tentei em dois navegadores.", "Acesso e conta", "alta", "novo", null, "Experiência", -48, 210, null, null, null],
    ["t-26002", "DES-26002", "cliente-caue", "A nota fiscal do último ciclo não aparece", "O pagamento foi confirmado ontem, mas o documento ainda não está no histórico.", "Cobrança", "normal", "em_triagem", "agente-marina", "Experiência", -164, 310, null, null, null],
    ["t-26003", "DES-26003", "cliente-ana", "Webhook interrompeu a sincronização", "Desde 14h os novos registros não chegam ao sistema integrado.", "Integrações", "critica", "em_atendimento", "agente-igor", "Integrações", -95, 42, -74, null, null],
    ["t-26004", "DES-26004", "cliente-caue", "Como convidar mais pessoas para o espaço?", "Preciso incluir três colegas na equipe para acompanhar os relatórios.", "Produto e uso", "normal", "aguardando_cliente", "agente-marina", "Experiência", -205, -10, -160, null, null],
    ["t-26005", "DES-26005", "cliente-ana", "A exportação ficou incompleta", "A planilha baixada não trouxe registros da primeira semana do mês.", "Dados e segurança", "alta", "resolvido", "agente-igor", "Integrações", -1100, 3000, -1040, -950, null],
    ["t-26006", "DES-26006", "cliente-caue", "Cobrança duplicada no cartão", "Identifiquei dois lançamentos iguais para o mesmo ciclo.", "Cobrança", "alta", "encerrado", "agente-marina", "Experiência", -4320, -4200, -4280, -4000, -3800],
    ["t-26007", "DES-26007", "cliente-ana", "Espaço indisponível para toda a equipe", "Ninguém da empresa consegue entrar desde o começo da manhã.", "Acesso e conta", "critica", "em_atendimento", "agente-marina", "Experiência", -780, -380, -700, null, null],
    ["t-26008", "DES-26008", "cliente-caue", "Integração reatribuída sem retorno", "O atendimento foi transferido e preciso confirmar quem está acompanhando.", "Integrações", "normal", "em_triagem", "agente-igor", "Integrações", -310, 140, null, null, null],
    ["t-26009", "DES-26009", "cliente-ana", "Alertas chegam com atraso", "As notificações aparecem alguns minutos depois da atualização.", "Produto e uso", "baixa", "novo", null, "Experiência", -35, 1080, null, null, null],
    ["t-26010", "DES-26010", "cliente-caue", "Preciso confirmar quem acessou um relatório", "Quero entender se é possível consultar a atividade recente do espaço.", "Dados e segurança", "normal", "em_atendimento", "agente-marina", "Experiência", -240, 900, -180, null, null],
    ["t-26011", "DES-26011", "cliente-ana", "Campo de observação não salva a edição", "Depois de atualizar a página, o texto volta para a versão anterior.", "Produto e uso", "alta", "em_triagem", "agente-marina", "Experiência", -390, -35, null, null, null],
    ["t-26012", "DES-26012", "cliente-caue", "Quero atualizar o e-mail de cobrança", "A conta financeira da empresa mudou de responsável.", "Cobrança", "baixa", "resolvido", "agente-marina", "Experiência", -970, 1500, -920, -810, null],
  ];
  for (const row of ticketRows) {
    const [id, protocol, customer, subject, description, category, priority, status, assigned, team, createdAgo, dueIn, firstReplyAgo, resolvedAgo, closedAgo] = row as (string | number | null)[];
    const createdAt = stamp(Number(createdAgo));
    const updatedAt = stamp(status === "novo" ? Number(createdAgo) : Math.min(0, Number(createdAgo) + 35));
    operations.push(database.prepare(`
      INSERT OR IGNORE INTO tickets (id,protocol,customer_id,subject,description,category,priority,status,assigned_to,team,created_at,updated_at,due_at,first_response_at,resolved_at,closed_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    `).bind(id, protocol, customer, subject, description, category, priority, status, assigned, team, createdAt, updatedAt, stamp(Number(dueIn)), firstReplyAgo === null ? null : stamp(Number(firstReplyAgo)), resolvedAgo === null ? null : stamp(Number(resolvedAgo)), closedAgo === null ? null : stamp(Number(closedAgo))));
  }

  const messages = [
    ["m-01", "t-26003", "cliente-ana", "O último evento recebido foi às 14h02. A integração continua ativa no painel externo.", "public", -86],
    ["m-02", "t-26003", "agente-igor", "Estou verificando a assinatura do evento e o horário da última entrega. Vou atualizar este chamado assim que concluir o diagnóstico.", "public", -70],
    ["m-03", "t-26003", "agente-igor", "Revisar validade do segredo e comparar payload de teste com evento original.", "internal", -66],
    ["m-04", "t-26004", "agente-marina", "Encontrei o caminho para convidar a equipe. Você pode me dizer se cada pessoa precisa de acesso de leitura ou edição?", "public", -40],
    ["m-05", "t-26005", "agente-igor", "Refiz a exportação usando o intervalo completo. O novo arquivo já inclui os registros da primeira semana.", "public", -950],
    ["m-06", "t-26005", "cliente-ana", "Agora está correto. Obrigada por verificar o intervalo.", "public", -930],
    ["m-07", "t-26008", "agente-marina", "Encaminhei para Integrações para comparar os registros de entrega.", "public", -290],
    ["m-08", "t-26011", "agente-marina", "A edição está em análise. Se puder, envie um exemplo do tipo de texto e do navegador usado.", "public", -355],
  ];
  for (const [id, ticketId, author, body, visibility, ago] of messages) {
    operations.push(database.prepare(`INSERT OR IGNORE INTO messages (id,ticket_id,author_id,body,visibility,created_at) VALUES (?,?,?,?,?,?)`).bind(id, ticketId, author, body, visibility, stamp(Number(ago))));
  }

  const events = [
    ["ev-01", "t-26003", "agente-igor", "status", "novo", "em_atendimento", null, -70],
    ["ev-02", "t-26003", "supervisora-luiza", "atribuicao", "agente-marina", "agente-igor", "Especialista em integrações", -68],
    ["ev-03", "t-26004", "agente-marina", "status", "em_atendimento", "aguardando_cliente", null, -40],
    ["ev-04", "t-26005", "agente-igor", "status", "em_atendimento", "resolvido", null, -950],
    ["ev-05", "t-26006", "cliente-caue", "status", "resolvido", "encerrado", "Cliente confirmou a solução", -3800],
    ["ev-06", "t-26007", "agente-marina", "prioridade", "alta", "critica", "Indisponibilidade para toda a equipe", -700],
    ["ev-07", "t-26008", "supervisora-luiza", "atribuicao", "agente-marina", "agente-igor", "Encaminhado para equipe de Integrações", -300],
    ["ev-08", "t-26011", "agente-marina", "status", "novo", "em_triagem", null, -360],
    ["ev-09", "t-26012", "agente-marina", "status", "em_atendimento", "resolvido", null, -810],
  ];
  for (const [id, ticketId, author, eventType, fromValue, toValue, reason, ago] of events) {
    operations.push(database.prepare(`INSERT OR IGNORE INTO ticket_events (id,ticket_id,author_id,event_type,from_value,to_value,reason,created_at) VALUES (?,?,?,?,?,?,?,?)`).bind(id, ticketId, author, eventType, fromValue, toValue, reason, stamp(Number(ago))));
  }

  operations.push(database.prepare(`INSERT OR IGNORE INTO satisfaction (id,ticket_id,customer_id,rating,comment,created_at) VALUES (?,?,?,?,?,?)`).bind("sat-01", "t-26006", "cliente-caue", 4, "Resolveram rápido e explicaram a origem da duplicidade.", stamp(-3700)));
  operations.push(database.prepare(`INSERT OR IGNORE INTO satisfaction (id,ticket_id,customer_id,rating,comment,created_at) VALUES (?,?,?,?,?,?)`).bind("sat-02", "t-26012", "cliente-caue", 5, "Orientação clara e sem complicação.", stamp(-780)));

  await database.batch(operations);

  const count = await database.prepare("SELECT COUNT(*) AS total FROM tickets").first<{ total: number }>();
  return { seeded: true, ticketCount: count?.total ?? 0 };
}
