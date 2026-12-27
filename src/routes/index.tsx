import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowDownLeft, ArrowUpRight, BarChart3, CalendarDays, Check, ChevronLeft, ChevronRight, CircleHelp, CreditCard, Eye, EyeOff, Flag, LayoutDashboard, Leaf, Menu, PiggyBank, Repeat2, Sparkles, Target, Trophy, Wallet, X } from "lucide-react";

export const Route = createFileRoute("/")({
  validateSearch: (search: Record<string, unknown>): { month?: number } => ({ ...(typeof search["month"] === "number" ? { month: search["month"] } : {}) }),
  head: () => ({ meta: [
    { title: "Melhorano — Seu panorama financeiro" },
    { name: "description", content: "Seu dinheiro com mais clareza. Acompanhe seu saldo, evolução financeira, pagamentos e metas no Melhorano." },
    { property: "og:title", content: "Melhorano — Seu panorama financeiro" },
    { property: "og:description", content: "Mais clareza hoje. Mais tranquilidade amanhã." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: Dashboard,
});

const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const chartData = [
  { day: "01", income: 1900, expense: 1100 }, { day: "05", income: 3200, expense: 1800 },
  { day: "10", income: 2900, expense: 1450 }, { day: "15", income: 5100, expense: 2600 },
  { day: "20", income: 4600, expense: 2100 }, { day: "25", income: 6700, expense: 3700 },
  { day: "31", income: 8500, expense: 4250 },
];
const months = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
const payments = [
  { name: "Aluguel", category: "Moradia", date: "05 JAN", amount: 1500, icon: Wallet, tone: "lilac", status: "Em 3 dias" },
  { name: "Internet", category: "Serviços", date: "08 JAN", amount: 119.9, icon: Repeat2, tone: "blue", status: "Em 6 dias" },
  { name: "Cartão de crédito", category: "Nubank · final 4821", date: "10 JAN", amount: 845.5, icon: CreditCard, tone: "peach", status: "Em 8 dias" },
];

function Dashboard() {
  const [visible, setVisible] = useState(true);
  const [menu, setMenu] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const month = Math.min(11, Math.max(0, Math.floor(search.month ?? 0)));
  const monthName = months[month] ?? "Janeiro";
  const display = (value: number) => visible ? money(value) : "R$ •••••";
  const navItems = [
    { label: "Visão geral", icon: LayoutDashboard, href: "#overview" },
    { label: "Evolução financeira", icon: BarChart3, href: "#evolution" },
    { label: "Pagamentos", icon: CalendarDays, href: "#payments" },
    { label: "Parcelamentos", icon: CreditCard, href: "#installments" },
    { label: "Orçamento e metas", icon: Target, href: "#goals" },
  ];
  return <div className="app-shell" data-testid={ready ? "dashboard-ready" : "dashboard-loading"}>
    {menu && <button className="sidebar-overlay" aria-label="Fechar navegação" onClick={() => setMenu(false)} />}
    <aside className={`sidebar ${menu ? "is-open" : ""}`}>
      <a className="brand" href="#overview" aria-label="Melhorano, início"><span className="brand-mark"><Leaf size={22} strokeWidth={2.2} /></span>melhorano<span className="brand-dot">.</span></a>
      <div className="workspace-label">SEU ESPAÇO FINANCEIRO</div>
      <nav aria-label="Navegação principal">{navItems.map(({ label, icon: Icon, href }, i) => <a key={label} href={href} className={`nav-item ${i === 0 ? "active" : ""}`} onClick={() => setMenu(false)}><Icon size={19} />{label}{i === 0 && <span className="active-dot" />}</a>)}</nav>
      <div className="sidebar-bottom"><div className="journey-card"><span className="journey-icon"><Sparkles size={20} /></span><h3>Um ano melhor começa aqui.</h3><p>Cada pequena escolha faz diferença no seu futuro.</p><a href="#goals">Acompanhar minhas metas <ArrowUpRight size={15} /></a></div><a href="#demo-note" className="help-link"><CircleHelp size={18} /> Sobre este painel</a><div className="profile"><span className="avatar">AC</span><div><strong>Ana Costa</strong><small>Meu espaço pessoal</small></div><span className="profile-status" /></div></div>
    </aside>
    <div className="main-shell">
      <header className="topbar"><div className="topbar-left"><button className="menu-button icon-button" aria-label="Abrir navegação" onClick={() => setMenu(!menu)}>{menu ? <X size={21} /> : <Menu size={21} />}</button><span className="breadcrumb">Meu espaço <ChevronRight size={13} /> <strong>Visão geral</strong></span></div><div className="topbar-right"><span className="year-tag"><span /> Seu melhor ano, 2027</span><span className="top-avatar">AC</span></div></header>
      <main id="overview">
        <section className="page-heading"><div><div className="eyebrow">CLAREZA PARA SEGUIR EM FRENTE</div><h1>Seu panorama financeiro<span>.</span></h1><p>Olá, Ana. Vamos cuidar do seu próximo passo?</p></div><div className="period-picker" aria-label="Período do painel"><button aria-label="Mês anterior" disabled={month === 0} onClick={() => navigate({ search: { month: month - 1 } })}><ChevronLeft size={16} /></button><span><CalendarDays size={16} />{monthName} 2027</span><button aria-label="Próximo mês" disabled={month === 11} onClick={() => navigate({ search: { month: month + 1 } })}><ChevronRight size={16} /></button></div></section>
        <div className="summary-grid">
          <section className="balance-card" aria-label="Saldo disponível"><div className="balance-top"><span><Wallet size={17} /> Saldo disponível</span><button className="balance-eye" aria-label={visible ? "Ocultar valores" : "Mostrar valores"} onClick={() => setVisible(!visible)}>{visible ? <Eye size={19} /> : <EyeOff size={19} />}</button></div><div className="balance-value">{display(12450)}<span>BRL</span></div><div className="balance-bottom"><span className="balance-trend"><ArrowUpRight size={15} /> +12,8%</span><span>em relação ao mês anterior</span></div><div className="balance-decoration" aria-hidden="true"><Leaf /></div></section>
          <section className="metric-card"><div className="metric-top"><span className="metric-icon mint"><ArrowDownLeft size={19} /></span><span>Receitas do mês</span><ArrowUpRight className="metric-arrow" size={16} /></div><strong>{display(8500)}</strong><div className="metric-foot"><span className="positive">↗ 8,2%</span> <span>vs. mês anterior</span></div><div className="mini-bars green" aria-hidden="true">{[28, 43, 34, 57, 48, 64, 56, 78, 69, 88, 80, 100].map((height, i) => <i key={i} style={{ height: `${height}%` }} />)}</div></section>
          <section className="metric-card"><div className="metric-top"><span className="metric-icon peach"><ArrowUpRight size={19} /></span><span>Despesas do mês</span><ArrowUpRight className="metric-arrow" size={16} /></div><strong>{display(4250)}</strong><div className="metric-foot"><span className="positive">↘ 4,5%</span> <span>vs. mês anterior</span></div><div className="mini-bars orange" aria-hidden="true">{[74, 93, 65, 79, 58, 70, 62, 46, 60, 40, 49, 34].map((height, i) => <i key={i} style={{ height: `${height}%` }} />)}</div></section>
          <section className="metric-card savings"><div className="metric-top"><span className="metric-icon lilac"><PiggyBank size={19} /></span><span>Economia do mês</span><ArrowUpRight className="metric-arrow" size={16} /></div><strong>{display(4250)}</strong><div className="metric-foot"><span className="positive">50% da receita</span></div><div className="savings-track"><span /></div><small>Seu futuro agradece.</small></section>
        </div>
        <section id="evolution" className="card evolution-card"><div className="section-heading"><div><h2>Evolução financeira</h2><p>Uma visão clara de como seu dinheiro se movimenta.</p></div><span className="small-tag">{monthName} 2027</span></div><div className="chart-heading"><div className="chart-legend"><span><i className="legend-dot income" />Receitas</span><span><i className="legend-dot expense" />Despesas</span></div><div className="period-result"><span>Resultado do período</span><strong>{visible ? "+ R$ 4.250,00" : "R$ •••••"} <ArrowUpRight size={16} /></strong></div></div><div className="financial-chart" data-testid="financial-chart" aria-label="Gráfico de receitas e despesas ao longo do mês">{ready && <ResponsiveContainer width="100%" height="100%"><ComposedChart data={chartData} margin={{ top: 18, right: 12, left: -12, bottom: 0 }}><defs><linearGradient id="incomeFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--chart-income)" stopOpacity={0.12} /><stop offset="100%" stopColor="var(--chart-income)" stopOpacity={0.01} /></linearGradient></defs><CartesianGrid stroke="var(--border)" strokeDasharray="4 5" vertical={false} /><XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} tickMargin={14} interval="preserveStartEnd" minTickGap={24} tickFormatter={(day: string) => `${day} ${monthName.slice(0, 3).toLowerCase()}`} /><YAxis domain={[0, 10000]} ticks={[0, 2500, 5000, 7500, 10000]} axisLine={false} tickLine={false} width={65} tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} tickFormatter={(value: number) => visible ? value === 0 ? "R$ 0" : `${value / 1000} mil` : "•••"} /><Tooltip formatter={(value: number, name: string) => [visible ? money(value) : "•••••", name]} labelFormatter={(day) => `${day} de ${monthName.toLowerCase()}`} contentStyle={{ borderRadius: 12, border: "1px solid var(--border)", fontSize: 12 }} /><Area isAnimationActive={false} type="monotone" dataKey="income" name="Receitas" stroke="var(--chart-income)" strokeWidth={3.5} fill="url(#incomeFill)" activeDot={{ r: 6, strokeWidth: 3, stroke: "var(--card)" }} /><Line isAnimationActive={false} type="monotone" dataKey="expense" name="Despesas" stroke="var(--chart-expense)" strokeWidth={3} dot={false} activeDot={{ r: 6 }} /></ComposedChart></ResponsiveContainer>}</div><div className="chart-insight"><span><Sparkles size={16} /><strong>Você está no caminho certo.</strong> Suas receitas superam as despesas neste mês.</span><span className="insight-pill">Balanço positivo <Check size={12} /></span></div></section>
        <div className="details-grid">
          <section id="payments" className="card payments-card"><div className="section-heading"><div><h2>Próximos pagamentos <span className="count-badge">3</span></h2><p>Organize hoje. Fique tranquilo amanhã.</p></div><CalendarDays size={19} className="muted-icon" /></div><div className="payment-list">{payments.map(({ name, category, date, amount, icon: Icon, tone, status }) => <div className="payment-row" key={name}><span className={`payment-icon ${tone}`}><Icon size={19} /></span><div className="payment-name"><strong>{name}</strong><small>{category}</small></div><div className="payment-date"><strong>{date}</strong><small>{status}</small></div><div className="payment-amount"><strong>{display(amount)}</strong><span>Pendente</span></div></div>)}</div><div className="payment-total"><span>Total previsto <CircleHelp size={13} /></span><strong>{display(2465.4)}</strong></div></section>
          <section id="installments" className="card installments-card"><div className="section-heading"><div><h2>Compromissos futuros</h2><p>Pequenas parcelas, visão completa.</p></div><CreditCard size={20} className="muted-icon" /></div><div className="installment-item"><span className="payment-icon blue"><CreditCard size={19} /></span><div><strong>Notebook</strong><small>Parcela 4 de 10</small></div><strong>{display(320)}</strong></div><div className="installment-progress"><span style={{ width: "40%" }} /></div><div className="installment-item"><span className="payment-icon peach"><Wallet size={19} /></span><div><strong>Sofá novo</strong><small>Parcela 2 de 6</small></div><strong>{display(180)}</strong></div><div className="installment-progress"><span style={{ width: "33%" }} /></div><div className="commitment-total"><span>Comprometido por mês</span><strong>{display(500)}</strong></div></section>
        </div>
        <div id="goals" className="goals-grid"><section className="card budget-card"><div className="section-heading"><div><h2>Seu orçamento</h2><p>Equilíbrio que cabe na sua rotina.</p></div><span className="small-tag">Este mês</span></div><div className="budget-value"><strong>{display(4250)}</strong><span>de {display(6000)}</span><span className="budget-percent">71%</span></div><div className="budget-progress"><span /></div><div className="budget-bottom"><span><i /> Dentro do planejado</span><span>{display(1750)} disponíveis</span></div></section><section className="card goal-card"><div className="section-heading"><div><h2>Uma meta, mais perto</h2><p>Passo a passo, você chega lá.</p></div><Flag size={19} className="muted-icon" /></div><div className="goal-body"><span className="goal-icon"><Target size={25} /></span><div><strong>Reserva de emergência</strong><p>{display(15000)} <span>de {display(20000)}</span></p></div><span className="goal-percentage">75%</span></div><div className="goal-progress"><span /></div></section></div>
        <section className="achievement"><span className="achievement-icon"><Trophy size={22} /></span><div><strong>Pequenas vitórias. Grandes mudanças.</strong><p>Você manteve seu balanço positivo por 3 meses seguidos. Continue assim!</p></div><span className="achievement-tag">3 meses de equilíbrio</span></section>
        <footer id="demo-note"><span className="footer-brand"><Leaf size={14} /> melhorano</span><p>Painel demonstrativo · valores e perfil fictícios · sem conexão com contas reais.</p><span>Mais clareza. Mais possibilidades.</span></footer>
      </main>
    </div>
  </div>;
}
