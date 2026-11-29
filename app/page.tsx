"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity, AlertCircle, ArrowDownToLine, ArrowUpRight, Bell, BookOpen, Check, CheckCheck,
  ChevronDown, CircleCheck, Clock3, Filter, FileText, LayoutDashboard, LifeBuoy, ListFilter, LogOut,
  MessageCircle, Paperclip, Plus, Search, Send, Settings2, ShieldCheck, Sparkles, Star, Ticket,
  Users, X, ChartNoAxesColumnIncreasing, RefreshCw, Eye, SlidersHorizontal, ChevronRight,
  ArrowRight, Inbox, LockKeyhole, FileClock, SearchCheck,
} from "lucide-react";
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer,
  Tooltip, XAxis, YAxis,
} from "recharts";
import type { Analytics, Article, Attachment, Profile, Role, Ticket as TicketType, TicketDetail, TicketEvent } from "../lib/ui";
import {
  avatarTones, categories, dateLabel, idleLabel, initials, priorities, priorityName,
  roles, slaState, statusName, statuses, teams, timeLabel,
} from "../lib/ui";

type View = "overview" | "queue" | "portal" | "knowledge" | "analytics" | "sla";
type Notice = { kind: "ok" | "error" | "info"; text: string };

const chartColors = ["#d8f36a", "#f5a85c", "#58c1a3", "#8e81d9", "#e77c8a", "#a0a8ba"];
const demos: Profile[] = [
  { id: "cliente-ana", name: "Ana Beatriz Moreira", email: "ana@demo.desenlace.local", role: "customer", team: "Clientes", avatar: "AM" },
  { id: "cliente-caue", name: "Cauê Oliveira", email: "caue@demo.desenlace.local", role: "customer", team: "Clientes", avatar: "CO" },
  { id: "agente-marina", name: "Marina Duarte", email: "marina@demo.desenlace.local", role: "agent", team: "Experiência", avatar: "MD" },
  { id: "agente-igor", name: "Igor Nascimento", email: "igor@demo.desenlace.local", role: "agent", team: "Integrações", avatar: "IN" },
  { id: "supervisora-luiza", name: "Luiza Monteiro", email: "luiza@demo.desenlace.local", role: "supervisor", team: "Experiência", avatar: "LM" },
  { id: "admin-helena", name: "Helena Campos", email: "helena@demo.desenlace.local", role: "admin", team: "Administração", avatar: "HC" },
];

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const controller = init?.signal ? null : new AbortController();
  const timeout = controller ? window.setTimeout(() => controller.abort(), 15_000) : undefined;
  let response: Response;
  try {
    response = await fetch(path, { ...init, signal: init?.signal ?? controller?.signal, headers: { ...(init?.body instanceof FormData ? {} : { "Content-Type": "application/json" }), ...init?.headers }, credentials: "same-origin" });
  } catch (error) {
    if (controller?.signal.aborted) {
      throw new Error("A central demorou demais para responder. Verifique a conexão e tente novamente.");
    }
    throw error;
  } finally {
    if (timeout !== undefined) window.clearTimeout(timeout);
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "A solicitação não foi concluída.");
  return data as T;
}

function Avatar({ name, tone, size = "normal" }: { name: string; tone?: string; size?: "small" | "normal" | "large" }) {
  const toneClass = tone ?? avatarTones[Math.abs(name.split("").reduce((sum, char) => sum + char.charCodeAt(0), 0)) % avatarTones.length];
  return <span className={`avatar ${toneClass} avatar-${size}`} aria-label={name}>{initials(name)}</span>;
}

function Loading({ label = "Carregando" }: { label?: string }) {
  return <div className="loading-state"><span className="spinner" /><span>{label}</span></div>;
}

function EmptyState({ icon: Icon, title, body, action }: { icon: typeof Inbox; title: string; body: string; action?: React.ReactNode }) {
  return <div className="empty-state"><span className="empty-mark"><Icon size={21} /></span><h3>{title}</h3><p>{body}</p>{action}</div>;
}

function Toast({ notice, close }: { notice: Notice; close: () => void }) {
  return <div className={`toast toast-${notice.kind}`} role="status"><span className="toast-icon">{notice.kind === "ok" ? <Check size={16} /> : notice.kind === "error" ? <AlertCircle size={16} /> : <Activity size={16} />}</span><span>{notice.text}</span><button aria-label="Fechar aviso" onClick={close}><X size={16} /></button></div>;
}

export default function Home() {
  const [booting, setBooting] = useState(true);
  const [bootError, setBootError] = useState("");
  const [user, setUser] = useState<Profile | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [loginRole, setLoginRole] = useState<Role>("agent");
  const [loggingIn, setLoggingIn] = useState(false);
  const [view, setView] = useState<View>("overview");
  const [tickets, setTickets] = useState<TicketType[]>([]);
  const [ticketsLoading, setTicketsLoading] = useState(false);
  const [queueQuery, setQueueQuery] = useState("");
  const [queueStatus, setQueueStatus] = useState("");
  const [queueCategory, setQueueCategory] = useState("");
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [analyticsDays, setAnalyticsDays] = useState("30");
  const [analyticsCategory, setAnalyticsCategory] = useState("");
  const [articles, setArticles] = useState<Article[]>([]);
  const [articleQuery, setArticleQuery] = useState("");
  const [articleCategory, setArticleCategory] = useState("");
  const [selectedArticle, setSelectedArticle] = useState<Article | null>(null);
  const [selectedTicket, setSelectedTicket] = useState<TicketDetail | null>(null);
  const [ticketLoading, setTicketLoading] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [trackProtocol, setTrackProtocol] = useState("");
  const [trackEmail, setTrackEmail] = useState("");
  const [tracking, setTracking] = useState<Record<string, unknown> | null>(null);
  const [trackError, setTrackError] = useState("");
  const [mobileMenu, setMobileMenu] = useState(false);

  const flash = useCallback((text: string, kind: Notice["kind"] = "ok") => {
    setNotice({ text, kind });
    window.setTimeout(() => setNotice(null), 4200);
  }, []);

  const loadSession = useCallback(async () => {
    const data = await api<{ user: Profile | null }>("/api/auth/me");
    setUser(data.user);
    if (data.user) {
      setTrackEmail(data.user.email);
      setView(data.user.role === "customer" ? "portal" : "overview");
    }
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        await api("/api/demo/bootstrap", { method: "POST", body: "{}" });
        await loadSession();
      } catch (error) {
        if (alive) setBootError(error instanceof Error ? error.message : "Não foi possível conectar à central.");
      } finally {
        if (alive) setBooting(false);
      }
    })();
    return () => { alive = false; };
  }, [loadSession]);

  const loadTickets = useCallback(async () => {
    if (!user) return;
    setTicketsLoading(true);
    const query = new URLSearchParams();
    if (queueQuery.trim()) query.set("q", queueQuery.trim());
    if (queueStatus) query.set("status", queueStatus);
    if (queueCategory) query.set("category", queueCategory);
    try {
      const data = await api<{ tickets: TicketType[] }>(`/api/tickets?${query.toString()}`);
      setTickets(data.tickets);
    } catch (error) {
      flash(error instanceof Error ? error.message : "Falha ao carregar chamados.", "error");
    } finally { setTicketsLoading(false); }
  }, [user, queueQuery, queueStatus, queueCategory, flash]);

  const loadAnalytics = useCallback(async () => {
    if (!user || user.role === "customer") return;
    setAnalyticsLoading(true);
    const query = new URLSearchParams({ days: analyticsDays });
    if (analyticsCategory) query.set("category", analyticsCategory);
    try { setAnalytics(await api<Analytics>(`/api/analytics?${query.toString()}`)); }
    catch (error) { flash(error instanceof Error ? error.message : "Falha ao carregar indicadores.", "error"); }
    finally { setAnalyticsLoading(false); }
  }, [user, analyticsDays, analyticsCategory, flash]);

  const loadArticles = useCallback(async () => {
    if (!user) return;
    const query = new URLSearchParams();
    if (articleQuery.trim()) query.set("q", articleQuery.trim());
    if (articleCategory) query.set("category", articleCategory);
    try { setArticles((await api<{ articles: Article[] }>(`/api/articles?${query.toString()}`)).articles); }
    catch (error) { flash(error instanceof Error ? error.message : "Falha ao carregar artigos.", "error"); }
  }, [user, articleQuery, articleCategory, flash]);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadTickets(), 0);
    return () => window.clearTimeout(timer);
  }, [loadTickets]);
  useEffect(() => {
    const timer = window.setTimeout(() => void loadAnalytics(), 0);
    return () => window.clearTimeout(timer);
  }, [loadAnalytics]);
  useEffect(() => {
    const timer = window.setTimeout(() => void loadArticles(), 0);
    return () => window.clearTimeout(timer);
  }, [loadArticles]);

  const openTicket = async (ticket: TicketType) => {
    setTicketLoading(true);
    setSelectedTicket(null);
    try { setSelectedTicket(await api<TicketDetail>(`/api/tickets/${ticket.id}`)); }
    catch (error) { flash(error instanceof Error ? error.message : "Não foi possível abrir o chamado.", "error"); }
    finally { setTicketLoading(false); }
  };

  const refreshSelected = async () => {
    if (!selectedTicket) return;
    const current = selectedTicket.ticket.id;
    const data = await api<TicketDetail>(`/api/tickets/${current}`);
    setSelectedTicket(data);
    await loadTickets();
  };

  const signIn = async () => {
    setLoggingIn(true);
    try {
      const profile = demos.find((item) => item.role === loginRole)!;
      await api("/api/auth/login", { method: "POST", body: JSON.stringify({ userId: profile.id }) });
      await loadSession();
      flash(`Você entrou como ${roles[profile.role].label.toLowerCase()}.`, "ok");
    } catch (error) { flash(error instanceof Error ? error.message : "Não foi possível entrar.", "error"); }
    finally { setLoggingIn(false); }
  };

  const signOut = async () => {
    try { await api("/api/auth/logout", { method: "POST", body: "{}" }); }
    finally { setUser(null); setSelectedTicket(null); setShowProfileMenu(false); setView("overview"); }
  };

  const createTicket = async (form: FormData) => {
    const result = await api<{ ticket: TicketType }>("/api/tickets", { method: "POST", body: form });
    setShowCreate(false);
    await loadTickets();
    flash(`Chamado aberto. Seu protocolo é ${result.ticket.protocol}.`, "ok");
    return result.ticket;
  };

  const showView = (next: View) => {
    setView(next);
    setMobileMenu(false);
    setSelectedTicket(null);
  };

  const role = user?.role ?? "customer";
  const viewTitle: Record<View, string> = {
    overview: "Visão da operação", queue: "Fila de chamados", portal: "Seu espaço de atendimento",
    knowledge: "Base de conhecimento", analytics: "Indicadores da operação", sla: "Regras de SLA",
  };
  const filteredTickets = useMemo(() => tickets, [tickets]);

  if (booting) return <main className="boot-screen"><div className="boot-logo"><img src="/brand/desenlace-simbolo-transparente.png" alt="Desenlace" /></div><Loading label="Preparando a central" /><small>Preparando o histórico de atendimento.</small></main>;
  if (!user) return <LoginScreen bootError={bootError} role={loginRole} setRole={setLoginRole} loading={loggingIn} onSignIn={signIn} />;

  const navItems: Array<{ id: View; label: string; icon: typeof LayoutDashboard }> = role === "customer" ? [
    { id: "portal", label: "Meu atendimento", icon: LifeBuoy },
    { id: "knowledge", label: "Ajuda e artigos", icon: BookOpen },
  ] : [
    { id: "overview", label: "Visão geral", icon: LayoutDashboard },
    { id: "queue", label: "Fila de chamados", icon: Ticket },
    { id: "knowledge", label: "Base de conhecimento", icon: BookOpen },
    { id: "analytics", label: "Indicadores", icon: ChartNoAxesColumnIncreasing },
    ...(role === "admin" ? [{ id: "sla" as View, label: "Configurar SLAs", icon: Settings2 }] : []),
  ];

  return <main className="workspace-shell">
    <aside className={`sidebar ${mobileMenu ? "sidebar-open" : ""}`}>
      <div className="brand-lockup"><img src="/brand/desenlace-simbolo-transparente.png" alt="" /><div><strong>DESENLACE</strong><small>Central de atendimento</small></div><button className="sidebar-close" aria-label="Fechar menu" onClick={() => setMobileMenu(false)}><X size={18} /></button></div>
      <div className="sidebar-section-label">ESPAÇO DE TRABALHO</div>
      <div className="workspace-switch"><span className="workspace-glyph">d</span><span><b>Órbita Workspace</b><small>Central de atendimento</small></span><ChevronDown size={15} /></div>
      <nav className="main-nav" aria-label="Navegação principal">
        {navItems.map((item) => <button key={item.id} className={`nav-item ${view === item.id ? "active" : ""}`} onClick={() => showView(item.id)}><item.icon size={18} strokeWidth={1.8} /><span>{item.label}</span>{item.id === "queue" && tickets.filter((ticket) => ["novo", "em_triagem", "em_atendimento"].includes(ticket.status)).length > 0 && <span className="nav-count">{tickets.filter((ticket) => ["novo", "em_triagem", "em_atendimento"].includes(ticket.status)).length}</span>}</button>)}
      </nav>
      {role !== "customer" && <div className="sidebar-bottom"><div className="sidebar-section-label">OPERAÇÃO</div><div className="team-mini"><span className="online-dot" /><span>Equipe em atendimento</span><b>4</b></div><div className="team-avatars"><Avatar name="Marina Duarte" size="small" /><Avatar name="Igor Nascimento" size="small" /><Avatar name="Luiza Monteiro" size="small" /><span className="team-extra">+2</span></div><div className="sidebar-note"><ShieldCheck size={16} /><span>Respostas revisadas por pessoas</span></div></div>}
      <div className="sidebar-user"><Avatar name={user.name} size="normal" /><span className="sidebar-user-copy"><b>{user.name}</b><small>{roles[role].label} · {user.team}</small></span><button aria-label="Sair" onClick={signOut}><LogOut size={17} /></button></div>
    </aside>
    {mobileMenu && <button className="mobile-scrim" aria-label="Fechar navegação" onClick={() => setMobileMenu(false)} />}
    <section className="main-area">
      <header className="topbar">
        <button className="mobile-menu-button" aria-label="Abrir menu" onClick={() => setMobileMenu(true)}><ListFilter size={20} /></button>
        <div className="breadcrumb"><span>Desenlace</span><ChevronRight size={14} /><strong>{viewTitle[view]}</strong></div>
        <div className="topbar-actions"><button className="icon-button notification-button" aria-label="Notificações" onClick={() => flash("Você está em dia com as notificações.", "info")}><Bell size={18} /><i /></button><div className="profile-menu-wrap"><button className="profile-trigger" onClick={() => setShowProfileMenu((value) => !value)}><Avatar name={user.name} size="small" /><span>{user.name.split(" ")[0]}</span><ChevronDown size={14} /></button>{showProfileMenu && <div className="profile-menu"><div className="profile-menu-heading">Trocar de perfil</div>{demos.map((item) => <button key={item.id} onClick={async () => { await api("/api/auth/login", { method: "POST", body: JSON.stringify({ userId: item.id }) }); await loadSession(); setShowProfileMenu(false); setSelectedTicket(null); flash(`Perfil alterado para ${roles[item.role].label.toLowerCase()}.`, "info"); }}><Avatar name={item.name} size="small" /><span>{item.name}<small>{roles[item.role].label}</small></span>{item.id === user.id && <Check size={15} />}</button>)}</div>}</div></div>
      </header>
      <div className="page-content">
        {view === "overview" && <Overview user={user} tickets={filteredTickets} analytics={analytics} analyticsLoading={analyticsLoading} onView={(next) => showView(next)} onQueueStatus={(next) => { setQueueStatus(next); showView("queue"); }} onOpenTicket={openTicket} onRefresh={loadTickets} />}
        {view === "queue" && <QueuePage tickets={filteredTickets} loading={ticketsLoading} query={queueQuery} setQuery={setQueueQuery} status={queueStatus} setStatus={setQueueStatus} category={queueCategory} setCategory={setQueueCategory} onOpenTicket={openTicket} onRefresh={loadTickets} />}
        {view === "portal" && <PortalPage tickets={filteredTickets} loading={ticketsLoading} onCreate={() => setShowCreate(true)} onOpenTicket={openTicket} onTrack={async (event) => { event.preventDefault(); setTrackError(""); setTracking(null); try { setTracking(await api(`/api/track?protocol=${encodeURIComponent(trackProtocol)}&email=${encodeURIComponent(trackEmail)}`)); } catch (error) { setTrackError(error instanceof Error ? error.message : "Não localizamos o protocolo."); } }} trackProtocol={trackProtocol} setTrackProtocol={setTrackProtocol} trackEmail={trackEmail} setTrackEmail={setTrackEmail} tracking={tracking} trackError={trackError} onViewKnowledge={() => showView("knowledge")} />}
        {view === "knowledge" && <KnowledgePage articles={articles} query={articleQuery} setQuery={setArticleQuery} category={articleCategory} setCategory={setArticleCategory} onOpen={setSelectedArticle} role={role} />}
        {view === "analytics" && <AnalyticsPage data={analytics} loading={analyticsLoading} days={analyticsDays} setDays={setAnalyticsDays} category={analyticsCategory} setCategory={setAnalyticsCategory} onRefresh={loadAnalytics} />}
        {view === "sla" && <SlaPage flash={flash} />}
      </div>
      <footer className="app-footer"><span className="app-demo-note"><ShieldCheck size={13} /> Ambiente de demonstração · Dados fictícios</span><span>Desenvolvido por <b>LMX Soluções Digitais</b></span></footer>
    </section>
    {showCreate && user.role === "customer" && <CreateTicketModal onClose={() => setShowCreate(false)} onSubmit={createTicket} flash={flash} />}
    {ticketLoading && <div className="modal-scrim"><div className="detail-loading"><Loading label="Abrindo chamado" /></div></div>}
    {selectedTicket && <TicketDrawer detail={selectedTicket} user={user} onClose={() => setSelectedTicket(null)} onRefresh={refreshSelected} flash={flash} onOpenArticle={setSelectedArticle} />}
    {selectedArticle && <ArticleModal article={selectedArticle} onClose={() => setSelectedArticle(null)} />}
    {notice && <Toast notice={notice} close={() => setNotice(null)} />}
  </main>;
}

function LoginScreen({ bootError, role, setRole, loading, onSignIn }: { bootError: string; role: Role; setRole: (role: Role) => void; loading: boolean; onSignIn: () => void }) {
  return <main className="login-screen">
    <section className="login-intro">
      <div className="login-brand"><img src="/brand/desenlace-logo-transparente.png" alt="Desenlace" /></div>
      <div className="login-copy"><p className="eyebrow light">ATENDIMENTO COM HISTÓRIA E PRAZO</p><h1>Cada solicitação<br /><em>chega a um desfecho.</em></h1><p>Um espaço para abrir, acompanhar e resolver chamados com clareza em cada etapa.</p></div>
      <div className="login-stats"><div><b>06</b><span>etapas rastreáveis</span></div><div><b>24/7</b><span>histórico disponível</span></div><div><b>100%</b><span>revisão humana</span></div></div>
      <div className="login-orbit orbit-one" /><div className="login-orbit orbit-two" />
    </section>
    <section className="login-panel">
      <div className="login-panel-top"><span className="status-live"><i /> CENTRAL DE ATENDIMENTO</span><span className="login-lock"><LockKeyhole size={14} /> Ambiente protegido</span></div>
      <div className="login-welcome"><p className="login-section-eyebrow"><Sparkles size={14} /> ESCOLHA SEU PERFIL</p><h2>Como você quer entrar?</h2><p>Escolha um perfil e veja a central pelo ponto de vista de cada pessoa.</p></div>
      {bootError && <div className="boot-error"><AlertCircle size={16} /><span>{bootError}</span><button type="button" onClick={() => window.location.reload()}>Tentar novamente</button></div>}
      <div className="profile-options" role="radiogroup" aria-label="Perfis disponíveis">
        {(["customer", "agent", "supervisor", "admin"] as Role[]).map((item) => {
          const demo = demos.find((entry) => entry.role === item)!;
          const RoleIcon = item === "customer" ? Users : item === "agent" ? MessageCircle : item === "supervisor" ? Eye : ShieldCheck;
          return <button key={item} role="radio" aria-checked={role === item} className={`profile-option profile-option-${item} ${role === item ? "selected" : ""}`} onClick={() => setRole(item)}><span className="profile-option-icon"><RoleIcon size={21} /></span><span className="profile-option-copy"><span className="profile-option-kicker">{demo.team}</span><b>{roles[item].label}</b><span className="profile-option-person"><i>{demo.avatar}</i><small>{demo.name}</small></span></span><span className={`profile-option-state ${role === item ? "is-selected" : ""}`}><small>{role === item ? "Selecionado" : "Escolher"}</small><span className="radio-dot">{role === item && <Check size={12} />}</span></span><span className="profile-option-glow" aria-hidden="true" /></button>;
        })}
      </div>
      <button className="button-primary login-submit" onClick={onSignIn} disabled={loading}>{loading ? <><span className="button-spinner" /> Preparando perfil…</> : <>Entrar como {roles[role].label.toLowerCase()} <ArrowRight size={17} /></>}</button>
      <footer className="login-footer"><span className="login-footer-note"><ShieldCheck size={14} /> Ambiente de demonstração · Dados fictícios</span><span>Desenvolvido por <b>LMX Soluções Digitais</b></span></footer>
    </section>
  </main>;
}

function Overview({ user, tickets, analytics, analyticsLoading, onView, onQueueStatus, onOpenTicket, onRefresh }: { user: Profile; tickets: TicketType[]; analytics: Analytics | null; analyticsLoading: boolean; onView: (view: View) => void; onQueueStatus: (status: string) => void; onOpenTicket: (ticket: TicketType) => void; onRefresh: () => void }) {
  const urgent = tickets.filter((ticket) => ticket.priority === "critica" || ticket.priority === "alta").filter((ticket) => !["resolvido", "encerrado"].includes(ticket.status));
  const late = tickets.filter((ticket) => slaState(ticket).className === "sla-late");
  const active = tickets.filter((ticket) => !["resolvido", "encerrado"].includes(ticket.status));
  const avatar = user.name.split(" ")[0];
  const todayLabel = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date()).toLocaleUpperCase("pt-BR");
  return <div className="view-stack">
    <div className="hero-row"><div><p className="eyebrow">{todayLabel} <span className="eyebrow-line" /></p><h1>Olá, {avatar}<span className="hero-period">.</span></h1><p className="page-subtitle">A operação está em movimento. Aqui está o que merece atenção agora.</p></div><button className="button-outline" onClick={onRefresh}><RefreshCw size={15} /> Atualizar dados</button></div>
    <div className="metric-grid">
      <MetricCard label="Chamados ativos" value={active.length} icon={Inbox} note={`${tickets.length} no período selecionado`} tone="plum" onClick={() => onView("queue")} />
      <MetricCard label="Atenção prioritária" value={urgent.length} icon={AlertCircle} note={`${late.length} fora do prazo de SLA`} tone="lime" onClick={() => onView("queue")} />
      <MetricCard label="Dentro do SLA" value={`${analytics?.summary.onTimeRate ?? 0}%`} icon={Clock3} note={`${analytics?.summary.onTime ?? 0} atendidos no prazo`} tone="mint" onClick={() => onView("analytics")} />
      <MetricCard label="Satisfação média" value={analytics?.summary.averageSatisfaction ? `${analytics.summary.averageSatisfaction.toFixed(1)} / 5` : "—"} icon={Star} note={`${analytics?.summary.satisfactionCount ?? 0} avaliações recebidas`} tone="rose" onClick={() => onView("analytics")} />
    </div>
    <section className="overview-flow-panel"><div className="section-heading"><div><p className="eyebrow">FLUXO DE ATENDIMENTO</p><h2>Em que etapa estão os chamados?</h2></div><button className="text-link" onClick={() => onView("queue")}>Explorar fila <ArrowUpRight size={15} /></button></div><div className="overview-flow-steps">{["novo", "em_triagem", "em_atendimento", "aguardando_cliente", "resolvido"].map((state, index, steps) => { const count = tickets.filter((ticket) => ticket.status === state).length; const share = tickets.length ? Math.max(4, Math.round((count / tickets.length) * 100)) : 4; return <button key={state} className={`overview-flow-step overview-flow-${state}`} onClick={() => onQueueStatus(state)}><span className="overview-flow-top"><i className={`lane-dot status-dot-${state}`} /><small>{String(index + 1).padStart(2, "0")}</small><b>{count}</b></span><span className="overview-flow-track"><i className={`overview-flow-bar overview-flow-bar-${state}`} style={{ width: `${share}%` }} /></span><span className="overview-flow-label">{statusName(state)}</span>{index < steps.length - 1 && <ChevronRight className="overview-flow-chevron" size={15} />}</button>; })}</div></section>
    <div className="overview-grid">
      <section className="panel-card focus-panel"><div className="section-heading"><div><p className="eyebrow">FOCO DA EQUIPE</p><h2>Chamados que pedem atenção</h2></div><button className="text-link" onClick={() => onView("queue")}>Ver fila <ArrowUpRight size={15} /></button></div>
        <div className="focus-list">{(late.length ? late : urgent).slice(0, 2).map((ticket) => <OverviewTicketCard key={ticket.id} ticket={ticket} onClick={() => onOpenTicket(ticket)} />)}{!(late.length || urgent.length) && <div className="calm-state"><span><CheckCheck size={21} /></span><div><b>Fila sob controle</b><small>Nenhum chamado prioritário está atrasado.</small></div></div>}</div>
      </section>
      <section className="panel-card mini-chart-panel"><div className="section-heading"><div><p className="eyebrow">RITMO DE ATENDIMENTO</p><h2>Chamados por dia</h2></div><span className="chart-range">30 dias <ChevronDown size={13} /></span></div>{analyticsLoading ? <div className="chart-placeholder"><span className="spinner" /></div> : <ResponsiveContainer width="100%" height={190}><AreaChart data={analytics?.trend ?? []} margin={{ top: 12, right: 6, left: -20, bottom: 0 }}><defs><linearGradient id="overviewGradient" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#988ae5" stopOpacity={0.34} /><stop offset="95%" stopColor="#988ae5" stopOpacity={0.01} /></linearGradient></defs><CartesianGrid vertical={false} stroke="#eeeaf4" strokeDasharray="4 5" /><XAxis dataKey="date" tickFormatter={(v) => v.slice(8)} tickLine={false} axisLine={false} tick={{ fill: "#8a8495", fontSize: 11 }} /><YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: "#8a8495", fontSize: 11 }} /><Tooltip contentStyle={{ borderRadius: 14, borderColor: "#e8e4ee", fontSize: 12 }} labelFormatter={(v) => `Data ${v}`} /><Area type="monotone" dataKey="total" stroke="#7768c2" strokeWidth={2.6} fill="url(#overviewGradient)" activeDot={{ r: 5, fill: "#d8f36a", stroke: "#7768c2", strokeWidth: 2 }} /></AreaChart></ResponsiveContainer>}</section>
    </div>
    <div className="below-grid">
      <section className="panel-card snapshot-panel"><div className="section-heading"><div><p className="eyebrow">RECORTE DA FILA</p><h2>Atividade recente</h2></div><button className="text-link" onClick={() => onView("queue")}>Abrir chamados <ArrowUpRight size={15} /></button></div><div className="snapshot-list">{tickets.slice(0, 4).map((ticket) => <OverviewTicketCard key={ticket.id} ticket={ticket} onClick={() => onOpenTicket(ticket)} />)}</div></section>
      <section className="pulse-card"><div className="pulse-head"><span className="pulse-icon"><Activity size={19} /></span><span className="pulse-label">PULSO DA OPERAÇÃO</span><span className="pulse-live">AO VIVO</span></div><h2>{active.length < 5 ? "Fluxo equilibrado" : "Fila em andamento"}</h2><p>Chamados aguardando cliente ficam pausados no cálculo de SLA. Cada transferência mantém justificativa e autoria no histórico.</p><div className="pulse-breakdown"><div><b>{tickets.filter((ticket) => ticket.status === "aguardando_cliente").length}</b><span>aguardando cliente</span></div><i /><div><b>{tickets.filter((ticket) => ticket.status === "em_atendimento").length}</b><span>em atendimento</span></div></div><button onClick={() => onView("analytics")}>Explorar indicadores <ArrowRight size={16} /></button></section>
    </div>
  </div>;
}

function MetricCard({ label, value, icon: Icon, note, tone, onClick }: { label: string; value: string | number; icon: typeof Inbox; note: string; tone: string; onClick: () => void }) {
  return <button className={`metric-card metric-${tone}`} onClick={onClick}><span className="metric-icon"><Icon size={18} /></span><span className="metric-label">{label}</span><strong>{value}</strong><small>{note}</small><span className="metric-open"><ArrowUpRight size={14} /></span></button>;
}

function OverviewTicketCard({ ticket, onClick }: { ticket: TicketType; onClick: () => void }) {
  const sla = slaState(ticket);
  const stage = portalStage(ticket.status);
  const StateIcon = ["resolvido", "encerrado"].includes(ticket.status) ? CheckCheck : ticket.status === "aguardando_cliente" ? Clock3 : ticket.status === "em_atendimento" ? MessageCircle : ticket.status === "em_triagem" ? Activity : Ticket;
  return <button className={`overview-ticket-card overview-ticket-${ticket.status}`} onClick={onClick}>
    <span className={`overview-ticket-priority priority-${ticket.priority}`} />
    <span className="overview-ticket-heading"><span className={`overview-ticket-mark overview-mark-${ticket.status}`}><StateIcon size={15} /></span><span className="ticket-protocol">{ticket.protocol}</span><span className={`status-chip status-${ticket.status}`}>{statusName(ticket.status)}</span></span>
    <b className="overview-ticket-title">{ticket.subject}</b>
    <span className="overview-ticket-meta"><span>{ticket.category}</span><i />{ticket.customer_name}</span>
    <span className="overview-ticket-stage"><small>ETAPA {stage.step}/4 · {stage.label}</small><span><i style={{ width: `${stage.percent}%` }} /></span></span>
    <span className="overview-ticket-footer"><span className={`sla-pill ${sla.className}`}><Clock3 size={12} />{sla.label}</span><span>{ticket.assignee_name ? ticket.assignee_name.split(" ")[0] : "Sem responsável"}<ArrowUpRight size={13} /></span></span>
  </button>;
}

function QueuePage({ tickets, loading, query, setQuery, status, setStatus, category, setCategory, onOpenTicket, onRefresh }: { tickets: TicketType[]; loading: boolean; query: string; setQuery: (value: string) => void; status: string; setStatus: (value: string) => void; category: string; setCategory: (value: string) => void; onOpenTicket: (ticket: TicketType) => void; onRefresh: () => void }) {
  const [layout, setLayout] = useState<"cards" | "lanes">("lanes");
  const [urgentOnly, setUrgentOnly] = useState(false);
  const active = tickets.filter((ticket) => ticket.status === "em_atendimento").length;
  const waiting = tickets.filter((ticket) => ticket.status === "aguardando_cliente").length;
  const urgent = tickets.filter((ticket) => ["critica", "alta"].includes(ticket.priority) && !["resolvido", "encerrado"].includes(ticket.status)).length;
  const visibleTickets = urgentOnly ? tickets.filter((ticket) => ["critica", "alta"].includes(ticket.priority) && !["resolvido", "encerrado"].includes(ticket.status)) : tickets;
  return <div className="view-stack"><div className="hero-row"><div><p className="eyebrow">OPERAÇÃO · ATENDIMENTO</p><h1>Fila de chamados<span className="hero-period">.</span></h1><p className="page-subtitle">Uma visão viva de prioridade, responsável, prazo e tempo sem atualização.</p></div><button className="button-outline" onClick={onRefresh}><RefreshCw size={15} /> Atualizar fila</button></div>
    <div className="queue-pulse-strip" aria-label="Resumo da fila"><button onClick={() => { setUrgentOnly(false); setStatus(""); }}><span className="pulse-strip-icon pulse-strip-violet"><Inbox size={17} /></span><span><small>Neste recorte</small><b>{tickets.length} chamados</b></span><span className="pulse-strip-arrow"><ArrowUpRight size={15} /></span></button><button onClick={() => { setUrgentOnly(false); setStatus("em_atendimento"); }}><span className="pulse-strip-icon pulse-strip-green"><Activity size={17} /></span><span><small>Em atendimento</small><b>{active} chamados</b></span><span className="pulse-strip-arrow"><ArrowUpRight size={15} /></span></button><button onClick={() => { setUrgentOnly(false); setStatus("aguardando_cliente"); }}><span className="pulse-strip-icon pulse-strip-amber"><Clock3 size={17} /></span><span><small>Aguardando cliente</small><b>{waiting} pausados</b></span><span className="pulse-strip-arrow"><ArrowUpRight size={15} /></span></button><button className={urgentOnly ? "selected" : ""} aria-pressed={urgentOnly} onClick={() => { setStatus(""); setUrgentOnly((current) => !current); }}><span className="pulse-strip-icon pulse-strip-rose"><AlertCircle size={17} /></span><span><small>{urgentOnly ? "Filtro prioritário ativo" : "Precisam de atenção"}</small><b>{urgent} prioritários</b></span><span className="pulse-strip-arrow"><ArrowUpRight size={15} /></span></button></div>
    <div className="queue-toolbar"><label className="search-field"><Search size={17} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar por assunto, protocolo ou cliente" /><kbd>/</kbd></label><label className="select-field"><Filter size={15} /><select value={status} onChange={(event) => setStatus(event.target.value)}><option value="">Todos os estados</option>{statuses.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label><label className="select-field"><ListFilter size={15} /><select value={category} onChange={(event) => setCategory(event.target.value)}><option value="">Todas as categorias</option>{categories.map((item) => <option key={item}>{item}</option>)}</select></label><div className="view-toggle" role="group" aria-label="Formato da fila"><button className={layout === "lanes" ? "active" : ""} aria-pressed={layout === "lanes"} onClick={() => setLayout("lanes")} title="Visualizar como quadro"><SlidersHorizontal size={15} /><span>Quadro</span></button><button className={layout === "cards" ? "active" : ""} aria-pressed={layout === "cards"} onClick={() => setLayout("cards")} title="Visualizar cartões"><LayoutDashboard size={15} /><span>Cartões</span></button></div></div>
    <div className="queue-meta"><span><b>{visibleTickets.length}</b> chamados encontrados</span><span className="queue-sort"><span className="online-dot" />{urgentOnly ? "Prioridades altas e críticas" : "Priorizados por urgência e prazo"}</span></div>
    {loading ? <Loading label="Atualizando fila" /> : visibleTickets.length === 0 ? <EmptyState icon={Ticket} title="Nenhum chamado neste recorte" body="Altere os filtros ou abra um novo chamado para iniciar o fluxo." /> : layout === "cards" ? <div className="ticket-grid">{visibleTickets.map((ticket) => <TicketCard key={ticket.id} ticket={ticket} onClick={() => onOpenTicket(ticket)} />)}</div> : <div className="ticket-lanes">{["novo", "em_triagem", "em_atendimento", "aguardando_cliente", "resolvido", "encerrado"].map((state, index) => <section key={state} className={`ticket-lane ticket-lane-${state}`}><div className="lane-heading"><span className="lane-index">{String(index + 1).padStart(2,"0")}</span><span className={`lane-dot status-dot-${state}`} /><b>{statusName(state)}</b><span>{visibleTickets.filter((ticket) => ticket.status === state).length}</span></div><div className="lane-cards">{visibleTickets.filter((ticket) => ticket.status === state).map((ticket) => <TicketCard key={ticket.id} ticket={ticket} onClick={() => onOpenTicket(ticket)} compact />)}</div></section>)}</div>}
  </div>;
}

function TicketCard({ ticket, onClick, compact = false }: { ticket: TicketType; onClick: () => void; compact?: boolean }) {
  const sla = slaState(ticket);
  return <button className={`ticket-card ticket-card-status-${ticket.status} ${compact ? "ticket-card-compact" : ""}`} onClick={onClick}><div className="ticket-card-top"><span className="ticket-protocol">{ticket.protocol}</span><span className={`priority-chip priority-chip-${ticket.priority}`}><i />{priorityName(ticket.priority)}</span></div><h3>{ticket.subject}</h3><p className="ticket-card-desc">{ticket.description}</p><div className="ticket-card-customer"><Avatar name={ticket.customer_name} size="small" /><span><b>{ticket.customer_name}</b><small>{ticket.category}</small></span><span className={`status-chip status-${ticket.status}`}>{statusName(ticket.status)}</span></div><div className="ticket-card-bottom"><span className={`sla-pill ${sla.className}`}><Clock3 size={13} />{sla.label}</span><span className="ticket-card-activity"><MessageCircle size={14} />{ticket.message_count}<Paperclip size={13} />{ticket.attachment_count}</span></div><div className="ticket-card-footer"><span>{ticket.assignee_name ? <><Avatar name={ticket.assignee_name} size="small" />{ticket.assignee_name.split(" ")[0]}</> : <><span className="unassigned-dot" />Sem responsável</>}</span><small>{idleLabel(ticket.updated_at)}</small></div></button>;
}

function portalStage(status: string) {
  const stages: Record<string, { label: string; step: number; percent: number }> = {
    novo: { label: "Recebido", step: 1, percent: 18 },
    em_triagem: { label: "Análise inicial", step: 2, percent: 40 },
    em_atendimento: { label: "Em atendimento", step: 3, percent: 68 },
    aguardando_cliente: { label: "Aguardando sua resposta", step: 3, percent: 68 },
    resolvido: { label: "Resolvido", step: 4, percent: 100 },
    encerrado: { label: "Concluído", step: 4, percent: 100 },
  };
  return stages[status] ?? { label: statusName(status), step: 1, percent: 18 };
}

function PortalPage({ tickets, loading, onCreate, onOpenTicket, onTrack, trackProtocol, setTrackProtocol, trackEmail, setTrackEmail, tracking, trackError, onViewKnowledge }: { tickets: TicketType[]; loading: boolean; onCreate: () => void; onOpenTicket: (ticket: TicketType) => void; onTrack: (event: React.FormEvent) => void; trackProtocol: string; setTrackProtocol: (value: string) => void; trackEmail: string; setTrackEmail: (value: string) => void; tracking: Record<string, unknown> | null; trackError: string; onViewKnowledge: () => void }) {
  const active = tickets.filter((ticket) => !["encerrado", "resolvido"].includes(ticket.status)).length;
  return <div className="view-stack portal-view">
    <div className="portal-banner">
      <div className="portal-copy">
        <p className="eyebrow light">ÓRBITA WORKSPACE · CENTRAL DE AJUDA</p>
        <h1>O que podemos<br />resolver <em>com você?</em></h1>
        <p>Conte o que aconteceu. A equipe acompanha cada etapa e mantém o histórico no mesmo lugar.</p>
        <div className="portal-hero-actions"><button className="button-lime" onClick={onCreate}><Plus size={17} /> Abrir chamado</button><button className="portal-link-button" onClick={onViewKnowledge}>Explorar artigos <ArrowRight size={16} /></button></div>
      </div>
      <div className="portal-art"><img src="/brand/desenlace-logo-transparente.png" alt="Logo Desenlace" /><div className="portal-art-caption"><span>UM PASSO DE CADA VEZ</span><b>Seu atendimento, com contexto.</b></div></div>
      <span className="portal-orbit portal-orbit-a" /><span className="portal-orbit portal-orbit-b" />
    </div>
    <div className="portal-content-grid">
      <section className="portal-tickets">
        <div className="section-heading"><div><p className="eyebrow">SEU HISTÓRICO</p><h2>Chamados recentes</h2></div><span className="portal-active-count">{active} em andamento</span></div>
        {loading ? <Loading label="Carregando seus chamados" /> : tickets.length ? <div className="portal-timeline">
          {tickets.map((ticket, index) => {
            const stage = portalStage(ticket.status);
            return <button key={ticket.id} className={`portal-ticket-row portal-ticket-row-${ticket.status}`} onClick={() => onOpenTicket(ticket)}>
              <span className="portal-ticket-rail"><i className={`portal-timeline-dot portal-timeline-dot-${ticket.status}`}>{ticket.status === "resolvido" || ticket.status === "encerrado" ? <Check size={13} /> : <FileClock size={13} />}</i>{index < tickets.length - 1 && <span />}</span>
              <span className="portal-ticket-main">
                <span className="portal-ticket-row-top"><span className="ticket-protocol">{ticket.protocol}</span><span className={`status-chip status-${ticket.status}`}>{statusName(ticket.status)}</span></span>
                <b className="portal-ticket-row-title">{ticket.subject}</b>
                <span className="portal-ticket-row-meta">{ticket.category}<i />Atualizado {timeLabel(ticket.updated_at)}<i />{ticket.message_count} {ticket.message_count === 1 ? "atualização" : "atualizações"}</span>
              </span>
              <span className="portal-ticket-progress"><span className="portal-ticket-progress-label"><small>ETAPA {stage.step} DE 4</small><b>{stage.label}</b></span><span className="portal-progress-track"><i style={{ width: `${stage.percent}%` }} /></span></span>
              <span className="portal-ticket-open" aria-hidden="true"><ArrowUpRight size={18} /></span>
            </button>;
          })}
        </div> : <EmptyState icon={LifeBuoy} title="Sua caixa está tranquila" body="Quando precisar, abra um chamado e acompanhe cada resposta por aqui." action={<button className="button-primary" onClick={onCreate}><Plus size={16} /> Abrir chamado</button>} />}
      </section>
      <aside className="portal-side-stack">
        <section className="portal-guide-panel">
          <div className="tracking-head"><span><SearchCheck size={18} /></span><div><b>Consultar protocolo</b><small>Encontre um chamado usando os dados de abertura.</small></div></div>
          <form onSubmit={onTrack}>
            <label>Protocolo<input value={trackProtocol} onChange={(event) => setTrackProtocol(event.target.value.toUpperCase())} placeholder="DES-260001" /></label>
            <label>E-mail de abertura<input type="email" value={trackEmail} onChange={(event) => setTrackEmail(event.target.value)} placeholder="voce@empresa.com" /></label>
            <button className="button-plum" type="submit">Consultar andamento <ArrowRight size={15} /></button>
            {trackError && <p className="form-error">{trackError}</p>}
            {tracking && <div className="tracking-result"><span className="ticket-protocol">{String((tracking.ticket as Record<string, unknown>)?.protocol ?? "")}</span><b>{String((tracking.ticket as Record<string, unknown>)?.subject ?? "")}</b><span className={`status-chip status-${String((tracking.ticket as Record<string, unknown>)?.status ?? "novo")}`}>{statusName(String((tracking.ticket as Record<string, unknown>)?.status ?? "novo"))}</span></div>}
          </form>
          <div className="portal-guide-divider" />
          <div className="portal-knowledge-prompt"><span><BookOpen size={17} /></span><div><b>Precisa de uma orientação?</b><small>Veja respostas para dúvidas frequentes.</small></div><button aria-label="Abrir artigos de ajuda" onClick={onViewKnowledge}><ArrowRight size={17} /></button></div>
        </section>
      </aside>
    </div>
  </div>;
}

function KnowledgePage({ articles, query, setQuery, category, setCategory, onOpen, role }: { articles: Article[]; query: string; setQuery: (value: string) => void; category: string; setCategory: (value: string) => void; onOpen: (article: Article) => void; role: Role }) {
  return <div className="view-stack"><div className="hero-row"><div><p className="eyebrow">CENTRAL DE CONTEÚDO · ÓRBITA WORKSPACE</p><h1>Conhecimento que<br />destrava<span className="hero-period">.</span></h1><p className="page-subtitle">Guias curtos para resolver dúvidas comuns e reduzir idas e voltas.</p></div><span className="article-total"><BookOpen size={16} /> {articles.length} artigos</span></div><div className="knowledge-search"><span><Search size={18} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Busque por acesso, cobrança, integrações…" /></span><select value={category} onChange={(event) => setCategory(event.target.value)}><option value="">Todas as categorias</option>{categories.map((item) => <option key={item}>{item}</option>)}</select></div><div className="category-rail"><button className={!category ? "active" : ""} onClick={() => setCategory("")}>Tudo</button>{categories.map((item) => <button key={item} className={category === item ? "active" : ""} onClick={() => setCategory(category === item ? "" : item)}>{item}</button>)}</div>{articles.length ? <div className="article-grid">{articles.map((article, index) => <ArticleCard key={article.id} article={article} index={index} onOpen={() => onOpen(article)} />)}</div> : <EmptyState icon={BookOpen} title="Nenhum artigo encontrado" body="Tente outro termo ou categoria para localizar uma orientação." />}<div className="knowledge-footer"><span><ShieldCheck size={17} /><b>Conteúdo revisado por especialistas.</b></span><span>Se a orientação não resolver, {role === "customer" ? "abra um chamado" : "registre uma resposta no chamado"}.</span></div></div>;
}

function ArticleCard({ article, index, onOpen }: { article: Article; index: number; onOpen: () => void }) {
  return <button className={`article-card article-card-${index % 4}`} onClick={onOpen}><div className="article-image"><img src={article.image_url} alt="" loading="lazy" /><span className="article-image-shape">{String(index + 1).padStart(2, "0")}</span><span className="article-category">{article.category}</span></div><div className="article-copy"><div className="article-meta"><span><Clock3 size={13} /> {article.reading_minutes} min de leitura</span><ArrowUpRight size={16} /></div><h3>{article.title}</h3><p>{article.summary}</p></div></button>;
}

function ArticleModal({ article, onClose }: { article: Article; onClose: () => void }) {
  return <div className="modal-scrim" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><article className="article-modal" role="dialog" aria-modal="true" aria-label={article.title}><button className="modal-close" aria-label="Fechar artigo" onClick={onClose}><X size={18} /></button><img className="article-modal-image" src={article.image_url} alt="" /><div className="article-modal-body"><span className="article-category static">{article.category}</span><h2>{article.title}</h2><p className="article-modal-summary">{article.summary}</p><div className="article-body-copy">{article.content.split(". ").map((sentence, index) => <p key={index}>{sentence.endsWith(".") ? sentence : `${sentence}.`}</p>)}</div><div className="article-feedback"><span>Esta orientação foi útil?</span><button onClick={onClose}><ThumbUpIcon /> Sim, obrigado</button><button onClick={onClose}>Ainda preciso de ajuda</button></div></div></article></div>;
}
function ThumbUpIcon() { return <Check size={15} />; }

function AnalyticsPage({ data, loading, days, setDays, category, setCategory, onRefresh }: { data: Analytics | null; loading: boolean; days: string; setDays: (value: string) => void; category: string; setCategory: (value: string) => void; onRefresh: () => void }) {
  return <div className="view-stack"><div className="hero-row"><div><p className="eyebrow">ANÁLISE · ATENDIMENTO</p><h1>Indicadores que<br />dão contexto<span className="hero-period">.</span></h1><p className="page-subtitle">Acompanhe volume, cumprimento de prazo, velocidade e satisfação.</p></div><button className="button-outline" onClick={onRefresh}><RefreshCw size={15} /> Atualizar indicadores</button></div><div className="analytics-filters"><span><ListFilter size={15} /> Filtrar por</span><select value={days} onChange={(event) => setDays(event.target.value)}><option value="7">Últimos 7 dias</option><option value="30">Últimos 30 dias</option><option value="90">Últimos 90 dias</option></select><select value={category} onChange={(event) => setCategory(event.target.value)}><option value="">Todas as categorias</option>{categories.map((item) => <option key={item}>{item}</option>)}</select><span className="filter-feedback">Os gráficos respondem aos filtros selecionados</span></div>{loading ? <Loading label="Calculando indicadores" /> : <>{data && <div className="metric-grid analytics-metrics"><MetricCard label="Chamados no período" value={data.summary.total} icon={Ticket} note="Abertos dentro do recorte" tone="plum" onClick={() => {}} /><MetricCard label="Dentro do SLA" value={`${data.summary.onTimeRate}%`} icon={Clock3} note={`${data.summary.onTime} no prazo · ${data.summary.late} atrasados`} tone="mint" onClick={() => {}} /><MetricCard label="1ª resposta média" value={`${data.summary.firstResponseMinutes} min`} icon={MessageCircle} note="Tempo até a primeira resposta pública" tone="lime" onClick={() => {}} /><MetricCard label="Satisfação" value={data.summary.satisfactionCount ? `${data.summary.averageSatisfaction.toFixed(1)} / 5` : "—"} icon={Star} note={`${data.summary.satisfactionCount} avaliações vinculadas`} tone="rose" onClick={() => {}} />
        </div>}<div className="analytics-grid"><section className="panel-card chart-panel"><div className="section-heading"><div><p className="eyebrow">VOLUME E PRAZO</p><h2>Ritmo dos chamados</h2></div><span className="chart-legend"><i /> Volume <i className="legend-sla" /> No prazo</span></div><ResponsiveContainer width="100%" height={270}><AreaChart data={data?.trend ?? []} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}><defs><linearGradient id="analyticsTotal" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#7363be" stopOpacity={0.26} /><stop offset="100%" stopColor="#7363be" stopOpacity={0} /></linearGradient><linearGradient id="analyticsSla" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#63b99d" stopOpacity={0.17} /><stop offset="100%" stopColor="#63b99d" stopOpacity={0} /></linearGradient></defs><CartesianGrid vertical={false} stroke="#eeeaf4" strokeDasharray="4 5" /><XAxis dataKey="date" tickFormatter={(value) => value.slice(5)} tickLine={false} axisLine={false} tick={{ fill: "#817a8c", fontSize: 11 }} minTickGap={14} /><YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: "#817a8c", fontSize: 11 }} /><Tooltip contentStyle={{ borderRadius: 14, borderColor: "#e8e4ee" }} labelFormatter={(value) => `Data ${value}`} /><Area type="monotone" dataKey="total" name="Chamados" stroke="#7363be" strokeWidth={2.5} fill="url(#analyticsTotal)" activeDot={{ r: 5, fill: "#d8f36a", stroke: "#7363be" }} /><Area type="monotone" dataKey="onTime" name="No prazo" stroke="#57aa8f" strokeWidth={2} fill="url(#analyticsSla)" /></AreaChart></ResponsiveContainer></section>
        <section className="panel-card category-chart-panel"><div className="section-heading"><div><p className="eyebrow">ORIGEM DA DEMANDA</p><h2>Por categoria</h2></div><button className="icon-button" aria-label="Filtrar categorias" onClick={() => setCategory("")}><Filter size={16} /></button></div><div className="donut-area"><ResponsiveContainer width="100%" height={210}><PieChart><Pie data={data?.categories ?? []} dataKey="value" nameKey="name" innerRadius={59} outerRadius={85} paddingAngle={4} stroke="none">{(data?.categories ?? []).map((entry, index) => <Cell key={entry.name} fill={chartColors[index % chartColors.length]} />)}</Pie><Tooltip contentStyle={{ borderRadius: 14, borderColor: "#e8e4ee" }} /></PieChart></ResponsiveContainer><div className="donut-center"><b>{data?.summary.total ?? 0}</b><small>chamados</small></div></div><div className="category-legend">{(data?.categories ?? []).map((item, index) => <button key={item.name} className={category === item.name ? "active" : ""} onClick={() => setCategory(category === item.name ? "" : item.name)}><i style={{ background: chartColors[index % chartColors.length] }} /><span>{item.name}</span><b>{item.value}</b></button>)}</div></section></div>
        <div className="analytics-bottom-grid"><section className="panel-card status-chart-panel"><div className="section-heading"><div><p className="eyebrow">ANDAMENTO</p><h2>Distribuição por estado</h2></div><span className="status-total">{data?.summary.total ?? 0} itens</span></div><ResponsiveContainer width="100%" height={220}><BarChart data={(data?.statuses ?? []).map((item) => ({ ...item, label: statusName(item.name) }))} layout="vertical" margin={{ top: 0, right: 12, left: 4, bottom: 0 }}><CartesianGrid horizontal={false} stroke="#eeeaf4" strokeDasharray="4 5" /><XAxis type="number" allowDecimals={false} hide /><YAxis type="category" dataKey="label" width={145} tickLine={false} axisLine={false} tick={{ fill: "#575163", fontSize: 12 }} /><Tooltip cursor={{ fill: "#f6f4fa" }} contentStyle={{ borderRadius: 14, borderColor: "#e8e4ee" }} /><Bar dataKey="value" name="Chamados" radius={[0, 8, 8, 0]} barSize={15}>{(data?.statuses ?? []).map((entry, index) => <Cell key={entry.name} fill={chartColors[index % chartColors.length]} />)}</Bar></BarChart></ResponsiveContainer></section><section className="sla-summary-card"><p className="eyebrow light">SAÚDE DO SLA</p><div className="sla-ring" style={{ "--sla-progress": `${data?.summary.onTimeRate ?? 0}%` } as React.CSSProperties}><div><b>{data?.summary.onTimeRate ?? 0}%</b><small>no prazo</small></div></div><div className="sla-breakdown"><span><i className="sla-dot good" />Dentro do prazo <b>{data?.summary.onTime ?? 0}</b></span><span><i className="sla-dot late" />Atrasados <b>{data?.summary.late ?? 0}</b></span><span><i className="sla-dot pause" />Pausados pelo cliente <b>{data?.summary.paused ?? 0}</b></span></div><p className="sla-footnote">Chamados aguardando retorno do cliente não consomem o tempo de SLA.</p></section></div></>}</div>;
}

function SlaPage({ flash }: { flash: (text: string, kind?: Notice["kind"]) => void }) {
  const [rules, setRules] = useState<Array<{ id: string; category: string; priority: string; first_response_minutes: number; resolution_minutes: number }>>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState("");
  const [selectedPriority, setSelectedPriority] = useState("alta");
  const load = useCallback(async () => {
    try { setRules((await api<{ rules: typeof rules }>("/api/sla")).rules); }
    catch (error) { flash(error instanceof Error ? error.message : "Falha ao carregar regras.", "error"); }
    finally { setLoading(false); }
  }, [flash]);
  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);
  const update = (id: string, key: "first_response_minutes" | "resolution_minutes", value: string) => setRules((prev) => prev.map((item) => item.id === id ? { ...item, [key]: Number(value) } : item));
  const save = async (rule: typeof rules[number]) => {
    if (!Number.isInteger(rule.first_response_minutes) || rule.first_response_minutes < 15 || !Number.isInteger(rule.resolution_minutes) || rule.resolution_minutes <= rule.first_response_minutes) {
      flash("Informe prazos em minutos inteiros; a resolução deve ser maior que a primeira resposta.", "error");
      return;
    }
    setSaving(rule.id);
    try { await api("/api/sla", { method: "PATCH", body: JSON.stringify({ id: rule.id, firstResponseMinutes: rule.first_response_minutes, resolutionMinutes: rule.resolution_minutes }) }); flash(`Regra ${priorityName(rule.priority).toLowerCase()} · ${rule.category} salva.`); }
    catch (error) { flash(error instanceof Error ? error.message : "Não foi possível salvar a regra.", "error"); }
    finally { setSaving(""); }
  };
  const priorityOptions = ["critica", "alta", "normal", "baixa"];
  return <div className="view-stack"><div className="hero-row"><div><p className="eyebrow">CONFIGURAÇÃO · ADMINISTRAÇÃO</p><h1>Prazos com<br />responsabilidade<span className="hero-period">.</span></h1><p className="page-subtitle">Ajuste a primeira resposta e a resolução por categoria e prioridade.</p></div><span className="sla-config-badge"><ShieldCheck size={16} /> Perfis e permissões ativos</span></div><div className="sla-explainer"><div className="sla-explainer-icon"><Clock3 size={20} /></div><div><b>Como o relógio funciona</b><p>O prazo conta em horas corridas a partir da abertura. Ao aguardar uma resposta do cliente, o relógio fica pausado. Reatribuições e mudanças relevantes ficam registradas no histórico.</p></div><span>CONFIGURÁVEL</span></div>{loading ? <Loading label="Carregando regras de SLA" /> : <><div className="sla-priority-picker"><div><p className="eyebrow">VISUALIZANDO PRAZOS PARA</p><b>{priorityName(selectedPriority)} prioridade</b></div><div className="sla-priority-tabs" role="group" aria-label="Selecionar prioridade">{priorityOptions.map((priority) => <button key={priority} className={`priority-tab priority-tab-${priority} ${selectedPriority === priority ? "active" : ""}`} aria-pressed={selectedPriority === priority} onClick={() => setSelectedPriority(priority)}><i />{priorityName(priority)}</button>)}</div></div><div className="sla-visual-grid">{categories.map((category, index) => { const rule = rules.find((item) => item.category === category && item.priority === selectedPriority); if (!rule) return null; const Icon = category === "Integrações" ? Activity : category === "Cobrança" ? FileText : category === "Dados e segurança" ? ShieldCheck : category === "Acesso e conta" ? LockKeyhole : Settings2; return <section key={category} className={`sla-visual-card sla-visual-card-${index % 5}`}><div className="sla-visual-card-heading"><span className="sla-category-glyph"><Icon size={18} /></span><span><b>{category}</b><small>Prazo corrido · minutos</small></span><span className="sla-category-index">{String(index + 1).padStart(2, "0")}</span></div><div className="sla-visual-metrics"><label><span><MessageCircle size={14} /> Primeira resposta</span><span className="sla-value-input"><input aria-label={`${category}: prazo da primeira resposta`} type="number" min="15" step="15" value={rule.first_response_minutes} onChange={(event) => update(rule.id, "first_response_minutes", event.target.value)} /><i>min</i></span></label><label><span><CircleCheck size={14} /> Resolução total</span><span className="sla-value-input"><input aria-label={`${category}: prazo de resolução`} type="number" min={rule.first_response_minutes + 1} step="30" value={rule.resolution_minutes} onChange={(event) => update(rule.id, "resolution_minutes", event.target.value)} /><i>min</i></span></label></div><div className="sla-visual-footer"><span className={`priority-chip priority-chip-${selectedPriority}`}><i />{priorityName(selectedPriority)} prioridade</span><button className="rule-save" disabled={saving === rule.id} onClick={() => void save(rule)}>{saving === rule.id ? <span className="button-spinner dark" /> : <Check size={15} />} Salvar regra</button></div></section>; })}</div></>}</div>;
}

function CreateTicketModal({ onClose, onSubmit, flash }: { onClose: () => void; onSubmit: (form: FormData) => Promise<TicketType>; flash: (text: string, kind?: Notice["kind"]) => void }) {
  const [sending, setSending] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [suggestion, setSuggestion] = useState<{ category: string; priority: string; relatedArticles: Array<{ id: string; title: string; summary: string; imageUrl: string }> } | null>(null);
  const [values, setValues] = useState({ subject: "", description: "", category: "", priority: "normal" });
  const [openedProtocol, setOpenedProtocol] = useState("");
  const suggest = async () => {
    if (`${values.subject} ${values.description}`.trim().length < 12) return;
    try { setSuggestion(await api("/api/suggest", { method: "POST", body: JSON.stringify(values) })); } catch { /* suggestions remain optional */ }
  };
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const data = new FormData();
    Object.entries(values).forEach(([key, value]) => data.append(key, value));
    files.forEach((file) => data.append("files", file));
    setSending(true);
    try { const ticket = await onSubmit(data); setOpenedProtocol(ticket.protocol); }
    catch (error) { flash(error instanceof Error ? error.message : "Não foi possível abrir o chamado.", "error"); }
    finally { setSending(false); }
  };
  return <div className="modal-scrim" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section className="create-modal" role="dialog" aria-modal="true" aria-labelledby="create-heading"><div className="modal-head"><div><p className="eyebrow">PORTAL DO CLIENTE</p><h2 id="create-heading">{openedProtocol ? "Chamado registrado" : "Conte o que aconteceu"}</h2></div><button className="modal-close" onClick={onClose} aria-label="Fechar"><X size={18} /></button></div>{openedProtocol ? <div className="success-ticket"><span className="success-check"><CheckCheck size={25} /></span><h3>Seu protocolo está pronto.</h3><p>A equipe já consegue acompanhar sua solicitação. Guarde este número para consultar o andamento.</p><div className="protocol-display">{openedProtocol}<button onClick={() => { void navigator.clipboard?.writeText(openedProtocol); flash("Protocolo copiado.", "ok"); }}><FileText size={15} /> Copiar</button></div><button className="button-primary full" onClick={onClose}>Voltar ao meu atendimento <ArrowRight size={16} /></button></div> : <form onSubmit={submit} className="create-form"><p className="form-intro">Descreva o cenário com detalhes. Não inclua senha, token ou dados completos de pagamento.</p><label>Assunto<input required minLength={6} maxLength={140} value={values.subject} onChange={(event) => setValues({ ...values, subject: event.target.value })} onBlur={() => void suggest()} placeholder="Ex.: Não consigo acessar meu espaço" /></label><label>O que aconteceu?<textarea required minLength={20} maxLength={4000} rows={5} value={values.description} onChange={(event) => setValues({ ...values, description: event.target.value })} onBlur={() => void suggest()} placeholder="Inclua o que você tentou, quando começou e quem foi impactado." /></label><div className="form-row"><label>Categoria<select required value={values.category} onChange={(event) => setValues({ ...values, category: event.target.value })}><option value="">Escolha uma categoria</option>{categories.map((item) => <option key={item}>{item}</option>)}</select></label><label>Impacto percebido<select value={values.priority} onChange={(event) => setValues({ ...values, priority: event.target.value })}>{priorities.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label></div>{suggestion && <div className="suggestion-inline"><Sparkles size={16} /><span>Talvez <b>{suggestion.category}</b> · prioridade <b>{priorityName(suggestion.priority)}</b></span><button type="button" onClick={() => setValues({ ...values, category: suggestion.category, priority: suggestion.priority })}>Aplicar sugestão</button></div>}<div className="attachment-drop"><label><input type="file" multiple onChange={(event) => setFiles(Array.from(event.target.files ?? []).slice(0, 5))} /><Paperclip size={16} /><span><b>Anexar arquivos de apoio</b><small>Até 5 itens · 10 MB por arquivo · 20 MB total</small></span><span className="attachment-add">Adicionar</span></label>{files.length > 0 && <div className="selected-files">{files.map((file) => <span key={`${file.name}-${file.lastModified}`}><FileText size={13} />{file.name}<button type="button" aria-label={`Remover ${file.name}`} onClick={() => setFiles((prev) => prev.filter((item) => item !== file))}><X size={13} /></button></span>)}</div>}</div><div className="modal-actions"><button type="button" className="button-outline" onClick={onClose}>Cancelar</button><button className="button-primary" disabled={sending}>{sending ? <><span className="button-spinner" /> Enviando…</> : <>Abrir chamado <ArrowRight size={16} /></>}</button></div></form>}</section></div>;
}

function TicketDrawer({ detail, user, onClose, onRefresh, flash, onOpenArticle }: { detail: TicketDetail; user: Profile; onClose: () => void; onRefresh: () => Promise<void>; flash: (text: string, kind?: Notice["kind"]) => void; onOpenArticle: (article: Article) => void }) {
  const [draft, setDraft] = useState("");
  const [internal, setInternal] = useState(false);
  const [sending, setSending] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [reason, setReason] = useState("");
  const [suggestion, setSuggestion] = useState<Record<string, unknown> | null>(null);
  const [showSatisfaction, setShowSatisfaction] = useState(false);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [busyAction, setBusyAction] = useState(false);
  const [now, setNow] = useState(0);
  const ticket = detail.ticket;
  const isSupport = user.role !== "customer";
  const [category, setCategory] = useState(ticket.category);
  const [priority, setPriority] = useState(ticket.priority);
  const [assignee, setAssignee] = useState(ticket.assigned_to ?? "");
  const [status, setStatus] = useState(ticket.status);
  const [team, setTeam] = useState(ticket.team);
  const statusIndex = Math.max(0, statuses.findIndex((item) => item.id === ticket.status));
  const loadSuggestion = useCallback(async () => {
    try { setSuggestion(await api(`/api/suggest`, { method: "POST", body: JSON.stringify({ subject: ticket.subject, description: ticket.description }) })); }
    catch { setSuggestion(null); }
  }, [ticket.description, ticket.subject]);
  useEffect(() => {
    const timer = window.setTimeout(() => { if (isSupport) void loadSuggestion(); }, 0);
    return () => window.clearTimeout(timer);
  }, [isSupport, loadSuggestion]);
  useEffect(() => {
    const updateNow = () => setNow(Date.now());
    updateNow();
    const timer = window.setInterval(updateNow, 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const patchTicket = async (values: Record<string, unknown>) => {
    setBusyAction(true);
    try {
      await api(`/api/tickets/${ticket.id}`, { method: "PATCH", body: JSON.stringify(values) });
      await onRefresh();
      setReason("");
      flash("Alteração registrada no histórico.");
    } catch (error) { flash(error instanceof Error ? error.message : "Não foi possível atualizar o chamado.", "error"); }
    finally { setBusyAction(false); }
  };
  const saveTriage = async () => {
    const assignmentChanged = assignee !== (ticket.assigned_to ?? "");
    await patchTicket({ category, priority, status, team, assignedTo: assignee || null, reason });
    if (assignmentChanged && reason.trim().length < 8) return;
  };
  const sendMessage = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!draft.trim()) return;
    setSending(true);
    const form = new FormData();
    form.append("body", draft.trim());
    form.append("visibility", internal ? "internal" : "public");
    files.forEach((file) => form.append("files", file));
    try { await api(`/api/tickets/${ticket.id}/messages`, { method: "POST", body: form }); setDraft(""); setFiles([]); await onRefresh(); flash(internal ? "Nota interna registrada." : "Resposta enviada ao cliente."); }
    catch (error) { flash(error instanceof Error ? error.message : "Não foi possível enviar a mensagem.", "error"); }
    finally { setSending(false); }
  };
  const submitSatisfaction = async () => {
    setBusyAction(true);
    try { await api(`/api/tickets/${ticket.id}/satisfaction`, { method: "POST", body: JSON.stringify({ rating, comment }) }); await onRefresh(); setShowSatisfaction(false); flash("Obrigado por avaliar este atendimento."); }
    catch (error) { flash(error instanceof Error ? error.message : "Não foi possível salvar sua avaliação.", "error"); }
    finally { setBusyAction(false); }
  };
  const related = (suggestion?.relatedArticles as Array<{ id: string; title: string; summary: string; category: string; imageUrl: string }> | undefined) ?? [];
  return <div className="modal-scrim drawer-scrim" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section className={`ticket-drawer ticket-drawer-${ticket.status}`} role="dialog" aria-modal="true" aria-labelledby="ticket-heading"><header className="drawer-header"><div><span className="ticket-protocol">{ticket.protocol}</span><span className={`status-chip status-${ticket.status}`}>{statusName(ticket.status)}</span><span className={`priority-chip priority-chip-${ticket.priority}`}><i />{priorityName(ticket.priority)}</span></div><button className="modal-close" aria-label="Fechar chamado" onClick={onClose}><X size={19} /></button></header><div className="drawer-body"><div className="drawer-main"><div className="ticket-title-block"><p className="eyebrow">{ticket.category} · ABERTO {timeLabel(ticket.created_at)} ATRÁS</p><h2 id="ticket-heading">{ticket.subject}</h2><p>{ticket.description}</p><div className="ticket-creator"><Avatar name={ticket.customer_name} /><span><b>{ticket.customer_name}</b><small>Cliente · {ticket.customer_email}</small></span><span className="created-time">{dateLabel(ticket.created_at)}</span></div></div>
      <div className="status-progress">{statuses.map((item, index) => <div key={item.id} className={`progress-step ${index <= statusIndex ? "reached" : ""} ${item.id === ticket.status ? "current" : ""}`}><span>{index < statusIndex ? <Check size={12} /> : index + 1}</span><small>{item.label}</small></div>)}</div>
      {isSupport && <section className="suggestion-card"><div className="suggestion-head"><span className="suggestion-spark"><Sparkles size={16} /></span><div><b>Sugestão local para revisão</b><small>Baseada no assunto e em regras simples. Você decide o que aplicar.</small></div><button aria-label="Atualizar sugestão" onClick={() => void loadSuggestion()}><RefreshCw size={14} /></button></div>{suggestion && <div className="suggestion-content"><span className="suggestion-badge">{String(suggestion.confidence ? Math.round(Number(suggestion.confidence) * 100) : 0)}% de correspondência</span><div className="suggestion-actions"><button onClick={() => { setCategory(String(suggestion.category)); void patchTicket({ category: suggestion.category, reason: "Sugestão local revisada e aplicada pela equipe" }); }}>Categoria: <b>{String(suggestion.category)}</b> <Check size={13} /></button><button onClick={() => { setPriority(String(suggestion.priority)); void patchTicket({ priority: suggestion.priority, reason: "Sugestão local revisada e aplicada pela equipe" }); }}>Prioridade: <b>{priorityName(String(suggestion.priority))}</b> <Check size={13} /></button></div><button className="suggestion-reply" onClick={() => setDraft(String(suggestion.reply ?? ""))}><span>Resposta sugerida</span><p>{String(suggestion.reply ?? "")}</p><small><ArrowRight size={13} /> Usar no editor para revisar</small></button></div>}</section>}
      {isSupport && related.length > 0 && <section className="related-articles"><div className="section-heading small"><div><p className="eyebrow">CONTEÚDO RELACIONADO</p><h3>Talvez ajude a resolver</h3></div></div><div className="related-article-row">{related.slice(0, 2).map((article) => <button key={article.id} onClick={() => onOpenArticle({ ...article, content: article.summary, keywords: "", reading_minutes: 4, image_url: article.imageUrl })}><img src={article.imageUrl} alt="" /><span><b>{article.title}</b><small>{article.category}</small></span><ArrowUpRight size={14} /></button>)}</div></section>}
      <section className="conversation-panel"><div className="section-heading"><div><p className="eyebrow">CONVERSA REGISTRADA</p><h3>Mensagens e atualizações</h3></div><span className="conversation-count">{detail.messages.length} mensagens</span></div><div className="conversation-list"><div className="message-bubble original-request"><Avatar name={ticket.customer_name} size="small" /><div><div className="message-meta"><b>{ticket.customer_name}</b><span>Solicitação inicial</span><time>{dateLabel(ticket.created_at)}</time></div><p>{ticket.description}</p></div></div>{detail.messages.map((message) => <div key={message.id} className={`message-bubble ${message.visibility === "internal" ? "internal-message" : ""} ${message.author_id === user.id ? "own-message" : ""}`}><Avatar name={message.author_name} size="small" /><div><div className="message-meta"><b>{message.author_name}</b>{message.visibility === "internal" ? <span className="internal-label"><Eye size={12} /> Nota interna</span> : <span>{roles[message.author_role]?.label}</span>}<time>{dateLabel(message.created_at)}</time></div><p>{message.body}</p>{detail.attachments.filter((attachment) => attachment.created_at === message.created_at).map((attachment) => <AttachmentLink key={attachment.id} attachment={attachment} />)}</div></div>)}{detail.events.map((event) => <EventLine key={event.id} event={event} />)}</div>
        {user.role === "customer" && ["resolvido", "encerrado"].includes(ticket.status) && <section className="satisfaction-box">{detail.satisfaction ? <div className="rating-saved"><span>{"★".repeat(detail.satisfaction.rating)}{"☆".repeat(5 - detail.satisfaction.rating)}</span><b>Você avaliou este atendimento em {detail.satisfaction.rating}/5</b><small>{detail.satisfaction.comment || "Obrigado por compartilhar sua opinião."}</small></div> : showSatisfaction ? <div className="rating-form"><b>Como foi sua experiência?</b><div className="rating-stars">{[1, 2, 3, 4, 5].map((item) => <button key={item} className={item <= rating ? "active" : ""} onClick={() => setRating(item)} aria-label={`${item} de 5 estrelas`}><Star size={23} fill={item <= rating ? "currentColor" : "none"} /></button>)}</div><textarea value={comment} onChange={(event) => setComment(event.target.value)} placeholder="Quer deixar um comentário? (opcional)" rows={3} /><button className="button-primary" onClick={() => void submitSatisfaction()} disabled={busyAction}>Enviar avaliação <ArrowRight size={15} /></button></div> : <div className="rating-invite"><span className="rating-star-icon"><Star size={18} /></span><div><b>Chamado resolvido. Conte como foi.</b><small>Sua avaliação fica vinculada ao protocolo {ticket.protocol}.</small></div><button className="button-outline" onClick={() => setShowSatisfaction(true)}>Avaliar</button></div>}</section>}
        <form className="reply-composer" onSubmit={sendMessage}><div className="composer-heading"><span>{isSupport && internal ? "Nota interna · só a equipe vê" : "Resposta visível ao cliente"}</span>{isSupport && <button type="button" className={`internal-toggle ${internal ? "active" : ""}`} onClick={() => setInternal((value) => !value)}><Eye size={13} /> {internal ? "Interna" : "Adicionar nota interna"}</button>}</div><textarea value={draft} onChange={(event) => setDraft(event.target.value)} placeholder={user.role === "customer" ? "Escreva uma resposta para a equipe…" : internal ? "Registre um contexto interno para a equipe…" : "Escreva uma resposta clara para o cliente…"} rows={3} /><div className="composer-footer"><label className="attach-button"><input type="file" multiple onChange={(event) => setFiles(Array.from(event.target.files ?? []).slice(0, 5))} /><Paperclip size={15} /> Anexar{files.length ? ` (${files.length})` : ""}</label><button className="button-primary" disabled={sending || !draft.trim()}>{sending ? <><span className="button-spinner" /> Enviando</> : <>{internal ? "Registrar nota" : "Enviar resposta"} <Send size={15} /></>}</button></div>{files.length > 0 && <div className="selected-files compact">{files.map((file) => <span key={file.name}>{file.name}<button type="button" onClick={() => setFiles((prev) => prev.filter((item) => item !== file))}><X size={12} /></button></span>)}</div>}</form>
      </section></div>
    <aside className="drawer-aside">{isSupport ? <><section className="detail-widget sla-widget"><div className="widget-heading"><span className="widget-icon widget-clock"><Clock3 size={16} /></span><div><b>Prazo de resolução</b><small>SLA da prioridade atual</small></div></div><span className={`sla-pill large ${slaState(ticket).className}`}><Clock3 size={14} />{slaState(ticket).label}</span><div className="widget-progress"><span style={{ width: `${Math.max(5, Math.min(100, 100 - Math.max(0, (now - Date.parse(ticket.created_at)) / Math.max(1, Date.parse(ticket.due_at) - Date.parse(ticket.created_at)) * 100)))}%` }} /></div><div className="widget-dates"><span>Aberto {dateLabel(ticket.created_at)}</span><span>Prazo {dateLabel(ticket.due_at)}</span></div></section>
        <section className="detail-widget"><div className="widget-heading"><span className="widget-icon widget-owner"><Users size={16} /></span><div><b>Responsabilidade</b><small>Defina quem acompanha</small></div></div><label className="drawer-field">Atendente<select value={assignee} onChange={(event) => setAssignee(event.target.value)}><option value="">Sem responsável</option>{detail.teamMembers.map((member) => <option key={member.id} value={member.id}>{member.name} · {member.team}</option>)}</select></label><label className="drawer-field">Equipe<select value={team} onChange={(event) => setTeam(event.target.value)}>{teams.map((item) => <option key={item}>{item}</option>)}</select></label></section>
        <section className="detail-widget"><div className="widget-heading"><span className="widget-icon widget-category"><Settings2 size={16} /></span><div><b>Classificação</b><small>Revise a triagem</small></div></div><label className="drawer-field">Categoria<select value={category} onChange={(event) => setCategory(event.target.value)}>{categories.map((item) => <option key={item}>{item}</option>)}</select></label><label className="drawer-field">Prioridade<select value={priority} onChange={(event) => setPriority(event.target.value)}>{priorities.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label><label className="drawer-field">Estado<select value={status} onChange={(event) => setStatus(event.target.value)}>{statuses.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label><label className="drawer-field">Justificativa de mudança<textarea rows={2} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Necessária para reatribuir." /></label><button className="button-plum full" disabled={busyAction} onClick={() => void saveTriage()}>{busyAction ? "Salvando…" : "Salvar alterações"} <Check size={15} /></button></section>
        <section className="detail-widget history-widget"><div className="widget-heading"><span className="widget-icon widget-history"><Activity size={16} /></span><div><b>Rastro do chamado</b><small>Alterações com autor e horário</small></div></div><div className="audit-list">{detail.events.slice(-5).reverse().map((event) => <EventLine key={event.id} event={event} compact />)}</div></section></> : <><section className="detail-widget customer-summary"><div className="widget-heading"><span className="widget-icon widget-clock"><FileClock size={16} /></span><div><b>Resumo do protocolo</b><small>Acompanhe as etapas</small></div></div><div className="summary-pair"><span>Protocolo</span><b>{ticket.protocol}</b></div><div className="summary-pair"><span>Categoria</span><b>{ticket.category}</b></div><div className="summary-pair"><span>Prioridade</span><b>{priorityName(ticket.priority)}</b></div><div className="summary-pair"><span>Prazo atual</span><b>{slaState(ticket).label}</b></div></section><section className="detail-widget customer-help"><span className="customer-help-visual"><BookOpen size={20} /></span><b>Veja se um guia pode ajudar</b><p>Artigos de orientação revisados pela equipe do Órbita Workspace.</p><a href="#base-conhecimento" onClick={(event) => { event.preventDefault(); onClose(); }}>Abrir central de ajuda <ArrowRight size={14} /></a></section></>}</aside></div></section></div>;
}

function EventLine({ event, compact = false }: { event: TicketEvent; compact?: boolean }) {
  const labels: Record<string, string> = { status: "Estado atualizado", atribuicao: "Responsável alterado", priority: "Prioridade alterada", categoria: "Categoria revisada", equipe: "Equipe atualizada", mensagem: "Resposta enviada", nota_interna: "Nota interna", abertura: "Chamado aberto" };
  const value = event.event_type === "status" ? `${statusName(event.from_value ?? "")} → ${statusName(event.to_value ?? "")}` : event.event_type === "priority" ? `${priorityName(event.from_value ?? "")} → ${priorityName(event.to_value ?? "")}` : event.event_type === "atribuicao" ? `${event.from_value ?? "Sem responsável"} → ${event.to_value ?? "Sem responsável"}` : event.to_value;
  return <div className={`event-line ${compact ? "event-line-compact" : ""}`}><span className="event-line-mark"><Activity size={12} /></span><span className="event-line-copy"><b>{labels[event.event_type] ?? "Atualização registrada"}</b><small>{event.author_name}{value ? ` · ${value}` : ""}{event.reason ? ` · ${event.reason}` : ""}</small></span><time>{timeLabel(event.created_at)}</time></div>;
}

function AttachmentLink({ attachment }: { attachment: Attachment }) {
  return <a className="attachment-link" href={`/api/attachments/${attachment.id}`}><FileText size={15} /><span>{attachment.file_name}<small>{formatBytes(attachment.size)}</small></span><ArrowDownToLine size={14} /></a>;
}
function formatBytes(size: number) { return size < 1024 * 1024 ? `${Math.max(1, Math.round(size / 1024))} KB` : `${(size / 1024 / 1024).toFixed(1)} MB`; }
