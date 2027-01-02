import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  Check,
  ChevronDown,
  CreditCard,
  LayoutDashboard,
  Menu,
  ShieldCheck,
  TrendingUp,
  Wallet,
  X,
} from "lucide-react";
import { FeaturePreview, HeroDashboardPreview } from "@/components/vendas/ProductPreviews";
import { trackMetaInitiateCheckout } from "@/lib/meta-pixel";

const CHECKOUT_URL = "https://pay.cakto.com.br/3f7qjvq_1582794?sck=pagina-de-vendas";

export const Route = createFileRoute("/lp")({
  head: () => ({
    meta: [
      { title: "Melhorano — Organização e Controle Financeiro Pessoal e Familiar" },
      {
        name: "description",
        content:
          "Organize suas receitas, despesas, contas, cartões, compromissos e metas em um só lugar. Acesso anual por R$ 49,90.",
      },
    ],
  }),
  component: LpPage,
});

const FEATURES = [
  {
    id: "movimentacoes" as const,
    title: "Entenda quanto entra e quanto sai",
    description:
      "Registre suas receitas e despesas de forma simples e mantenha o histórico organizado por categorias e períodos.",
    benefit: "Saiba exatamente para onde vai o seu dinheiro ao longo do mês.",
  },
  {
    id: "contas" as const,
    title: "Saiba onde seu dinheiro está",
    description:
      "Acompanhe o saldo de suas contas bancárias, reservas e dinheiro em espécie em uma única visão consolidada.",
    benefit: "Evite planilhas soltas e tenha clareza do seu saldo disponível.",
  },
  {
    id: "cartoes" as const,
    title: "Saiba quanto já está comprometido",
    description:
      "Controle suas faturas atuais, compras parceladas e limites utilizados sem perder o acompanhamento dos próximos meses.",
    benefit: "Antecipe o impacto das parcelas no seu orçamento futuro.",
  },
  {
    id: "compromissos" as const,
    title: "Antecipe os pagamentos futuros",
    description:
      "Organize contas fixas, vencimentos recorrentes e pagamentos pendentes para acompanhar o que já foi pago ou ainda vence.",
    benefit: "Reduza esquecimentos e mantenha seus pagamentos em dia.",
  },
  {
    id: "metas" as const,
    title: "Acompanhe o que deseja conquistar",
    description:
      "Defina objetivos financeiros pessoais ou familiares e acompanhe o progresso de cada meta ao longo do tempo.",
    benefit: "Transforme planos em metas mensuráveis e fáceis de acompanhar.",
  },
  {
    id: "evolucao" as const,
    title: "Veja como sua organização está evoluindo",
    description:
      "Visualize gráficos e comparativos mensais que mostram como sua organização financeira evolui mês a mês.",
    benefit: "Tome decisões com base em dados reais do seu próprio histórico.",
  },
];

const SHOWCASE_TABS = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "evolucao", label: "Evolução", icon: TrendingUp },
  { id: "contas", label: "Contas", icon: Wallet },
  { id: "cartoes", label: "Cartões", icon: CreditCard },
] as const;

const FAQS = [
  {
    q: "Preciso entender de finanças para utilizar o Melhorano?",
    a: "Não. O Melhorano foi desenhado para ser simples e direto. Você só precisa registrar suas entradas, saídas, contas e cartões para visualizar sua situação financeira com clareza.",
  },
  {
    q: "Preciso conectar minha conta bancária?",
    a: "Não. O Melhorano não se conecta às suas contas bancárias nem solicita senhas de banco. Você mantém total privacidade e controle sobre seus registros.",
  },
  {
    q: "Como registro minhas receitas e despesas?",
    a: "Os lançamentos são feitos manualmente por você, de forma rápida, pelo celular ou computador. Assim você acompanha cada movimentação sem depender de integrações bancárias.",
  },
  {
    q: "O pagamento é mensal?",
    a: "Não. O pagamento é único: R$ 49,90 por 12 meses de acesso (equivalente aproximado a R$ 4,16 por mês, sem cobrança mensal).",
  },
  {
    q: "Como funciona o acesso por 12 meses?",
    a: "Assim que o pagamento é confirmado pela Cakto, sua licença anual é liberada automaticamente para o mesmo e-mail utilizado na compra. Basta acessar o Melhorano pelo navegador e entrar com esse e-mail para começar a usar pelos próximos 12 meses.",
  },
  {
    q: "Preciso instalar algum programa?",
    a: "Não. O Melhorano é um aplicativo web que funciona direto no navegador e também pode ser instalado como PWA na tela inicial do celular, sem precisar baixar pela Play Store ou App Store.",
  },
  {
    q: "Como funciona a garantia de 30 dias?",
    a: "Por lei, compras online contam com 7 dias de direito de arrependimento. No Melhorano, esse prazo é ampliado para 30 dias totais de garantia: se não ficar satisfeito, basta solicitar o reembolso pela Cakto.",
  },
];

function LpPage() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<(typeof SHOWCASE_TABS)[number]["id"]>("dashboard");
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [legalModal, setLegalModal] = useState<"privacy" | "terms" | null>(null);

  const handleCheckoutClick = () => {
    trackMetaInitiateCheckout();
  };

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#f8faf9] text-[#143529] antialiased">
      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-[#e3e9e6]/80 bg-[#f8faf9]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <a href="#topo" className="flex items-center gap-2.5" aria-label="Melhorano">
            <img
              src="/logo-melhorano.svg"
              alt="Melhorano"
              className="h-8 w-auto object-contain sm:h-9"
            />
          </a>

          <nav className="hidden items-center gap-7 text-sm font-medium text-[#3b5248] md:flex">
            <a href="#funcionalidades" className="transition hover:text-[#143529]">
              Funcionalidades
            </a>
            <a href="#demonstracao" className="transition hover:text-[#143529]">
              Demonstração
            </a>
            <a href="#como-funciona" className="transition hover:text-[#143529]">
              Como funciona
            </a>
            <a href="#oferta" className="transition hover:text-[#143529]">
              Plano
            </a>
            <a href="#faq" className="transition hover:text-[#143529]">
              Dúvidas
            </a>
          </nav>

          <div className="hidden items-center gap-3 md:flex">
            <Link
              to="/login"
              className="rounded-xl px-3.5 py-2 text-sm font-medium text-[#3b5248] transition hover:bg-[#e3e9e6]/50 hover:text-[#143529]"
            >
              Já sou cliente
            </Link>
            <a
              href="#oferta"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#143529] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1d4a3a]"
            >
              Conhecer o Melhorano
            </a>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#e3e9e6] bg-white text-[#143529] md:hidden"
            aria-label={mobileMenuOpen ? "Fechar menu" : "Abrir menu"}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>

        {/* Mobile Menu */}
        {mobileMenuOpen && (
          <div className="border-t border-[#e3e9e6] bg-white px-4 py-4 md:hidden">
            <nav className="flex flex-col gap-3 text-sm font-medium text-[#143529]">
              <a
                href="#funcionalidades"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg px-2 py-1.5 hover:bg-[#f6f8f7]"
              >
                Funcionalidades
              </a>
              <a
                href="#demonstracao"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg px-2 py-1.5 hover:bg-[#f6f8f7]"
              >
                Demonstração
              </a>
              <a
                href="#como-funciona"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg px-2 py-1.5 hover:bg-[#f6f8f7]"
              >
                Como funciona
              </a>
              <a
                href="#oferta"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg px-2 py-1.5 hover:bg-[#f6f8f7]"
              >
                Plano — R$ 49,90
              </a>
              <a
                href="#faq"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg px-2 py-1.5 hover:bg-[#f6f8f7]"
              >
                Dúvidas
              </a>
              <div className="mt-2 flex flex-col gap-2 border-t border-[#e3e9e6] pt-3">
                <a
                  href="#oferta"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center justify-center rounded-xl bg-[#143529] px-4 py-3 text-sm font-semibold text-white"
                >
                  Conhecer o Melhorano
                </a>
                <Link
                  to="/login"
                  className="flex items-center justify-center rounded-xl border border-[#e3e9e6] px-4 py-2.5 text-sm font-medium text-[#143529]"
                >
                  Já sou cliente
                </Link>
              </div>
            </nav>
          </div>
        )}
      </header>

      <main id="topo">
        {/* SEÇÃO 1 — HERO */}
        <section className="px-4 pt-12 pb-16 sm:px-6 sm:pt-16 sm:pb-24">
          <div className="mx-auto max-w-6xl">
            <div className="mx-auto max-w-4xl text-center">
              <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-[#e3e9e6] bg-white px-3.5 py-1.5 text-xs font-semibold uppercase tracking-wider text-[#3b5248] shadow-xs">
                <span className="h-2 w-2 rounded-full bg-emerald-600" />
                Organização financeira pessoal e familiar
              </div>

              <h1 className="text-4xl font-extrabold tracking-tight text-[#143529] sm:text-6xl sm:leading-[1.06]">
                Você trabalha pelo seu dinheiro.{" "}
                <span className="block text-emerald-700">
                  Mas sabe para onde ele está indo?
                </span>
              </h1>

              <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-[#5f726a] sm:text-lg">
                Organize suas receitas, despesas, cartões, parcelas e metas em um só lugar. Tenha
                mais clareza sobre sua vida financeira em 2027.
              </p>

              <div className="mt-7 space-y-1">
                <p className="text-sm font-semibold text-[#143529] sm:text-base">
                  R$ 49,90 é o valor total. Você paga uma única vez.
                </p>
                <p className="text-xs text-[#5f726a] sm:text-sm">
                  Sem mensalidade. Sem cobranças recorrentes.
                </p>
              </div>

              <div className="mt-5 flex flex-col items-center justify-center gap-3 sm:flex-row">
                <a
                  href={CHECKOUT_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={handleCheckoutClick}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#143529] px-7 py-4 text-sm font-semibold text-white shadow-sm transition hover:bg-[#1d4a3a] sm:w-auto sm:text-base"
                >
                  Quero meu acesso por R$ 49,90
                  <ArrowRight size={17} />
                </a>
                <a
                  href="#como-funciona"
                  className="inline-flex w-full items-center justify-center rounded-xl border border-[#dce4e0] bg-white px-6 py-4 text-sm font-semibold text-[#143529] transition hover:bg-[#f6f8f7] sm:w-auto"
                >
                  Ver como funciona
                </a>
              </div>
              <p className="mt-3.5 text-xs font-medium text-[#5f726a]">
                12 meses de acesso · 30 dias de garantia
              </p>
            </div>

            <div className="mt-12 sm:mt-14">
              <HeroDashboardPreview />
            </div>
          </div>
        </section>

        {/* BLOCO DE PREÇO E ACESSIBILIDADE */}
        <section className="border-t border-[#e3e9e6] bg-white px-4 py-14 sm:px-6 sm:py-20">
          <div className="mx-auto max-w-4xl rounded-3xl border border-[#e3e9e6] bg-[#f8faf9] p-6 text-center shadow-sm sm:p-10">
            <h2 className="text-2xl font-bold tracking-tight text-[#143529] sm:text-4xl sm:leading-tight">
              Por que o Melhorano custa tão pouco?
            </h2>
            <div className="mx-auto mt-5 max-w-2xl space-y-4 text-sm leading-relaxed text-[#5f726a] sm:text-base">
              <p>
                Porque organizar a vida financeira não deveria ser mais uma despesa pesada no seu
                orçamento. O Melhorano foi pensado para tornar essa organização acessível, sem abrir
                mão de uma experiência completa de uso — não é uma planilha simples nem uma
                demonstração.
              </p>
              <p>
                Por <strong className="font-semibold text-[#143529]">R$ 49,90</strong>, você tem{" "}
                <strong className="font-semibold text-[#143529]">12 meses de acesso</strong> ao
                sistema (aproximadamente R$ 4,16 por mês), com recursos para acompanhar receitas,
                despesas, cartões, parcelamentos, contas e metas em um só lugar.
              </p>
              <p>
                E ainda conta com{" "}
                <strong className="font-semibold text-[#143529]">30 dias de garantia</strong>.
                Comece seu ano com planejamento e tenha mais controle sobre suas finanças em 2027.
              </p>
            </div>
            <div className="mt-8">
              <a
                href={CHECKOUT_URL}
                target="_blank"
                rel="noopener noreferrer"
                onClick={handleCheckoutClick}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-7 py-4 text-center text-base font-semibold text-white shadow-sm transition hover:bg-emerald-700 sm:w-auto"
              >
                Garantir meu acesso por R$ 49,90
                <ArrowRight size={18} />
              </a>
            </div>
          </div>
        </section>

        {/* SEÇÃO 2 — IDENTIFICAÇÃO DO PROBLEMA */}
        <section className="border-y border-[#e3e9e6] bg-white px-4 py-16 sm:px-6 sm:py-24">
          <div className="mx-auto max-w-6xl">
            <div className="mx-auto max-w-2xl text-center">
              <h2 className="text-2xl font-bold tracking-tight text-[#143529] sm:text-3xl">
                Você sabe exatamente quanto ainda falta pagar este mês?
              </h2>
              <p className="mt-4 text-base leading-relaxed text-[#5f726a]">
                Abrir vários aplicativos de banco, esquecer vencimentos, perder o controle das
                parcelas no cartão e chegar ao fim do mês sem saber para onde o dinheiro foi. Quando
                suas informações estão espalhadas, decidir sobre seu dinheiro fica muito mais
                difícil.
              </p>
            </div>

            <div className="mt-12 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                {
                  title: "O cartão compromete seu próximo salário",
                  desc: "Compras parceladas se acumulam e você perde a clareza sobre o que ainda precisa pagar.",
                },
                {
                  title: "As contas chegam e você é pego de surpresa",
                  desc: "Despesas futuras ficam espalhadas e dificultam o planejamento do mês.",
                },
                {
                  title: "Você quer economizar, mas não acompanha seu progresso",
                  desc: "A meta existe, mas falta uma maneira clara de visualizar sua evolução.",
                },
                {
                  title: "Você recebe, paga contas e não sabe para onde o dinheiro foi",
                  desc: "Sem acompanhar as entradas e saídas, fica difícil entender como o dinheiro está sendo utilizado.",
                },
              ].map((item) => (
                <div
                  key={item.title}
                  className="rounded-2xl border border-[#e3e9e6] bg-[#f8faf9] p-6"
                >
                  <div className="mb-3 h-1.5 w-8 rounded-full bg-emerald-600/70" />
                  <h3 className="text-base font-semibold text-[#143529]">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#5f726a]">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* SEÇÃO 3 — APRESENTAÇÃO DA SOLUÇÃO */}
        <section id="funcionalidades" className="px-4 py-16 sm:px-6 sm:py-24">
          <div className="mx-auto max-w-6xl">
            <div className="mx-auto max-w-2xl text-center">
              <p className="text-xs font-semibold uppercase tracking-widest text-emerald-700">
                Funcionalidades
              </p>
              <h2 className="mt-2 text-2xl font-bold tracking-tight text-[#143529] sm:text-3xl">
                Tudo conectado. Mais clareza para cuidar do seu dinheiro.
              </h2>
            </div>

            <div className="mt-14 space-y-16 sm:space-y-20">
              {FEATURES.map((feat, idx) => {
                const isReversed = idx % 2 === 1;
                return (
                  <div
                    key={feat.id}
                    className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-12"
                  >
                    <div className={`lg:col-span-5 ${isReversed ? "lg:order-2" : ""}`}>
                      <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#143529] text-xs font-bold text-white">
                        {idx + 1}
                      </span>
                      <h3 className="mt-4 text-xl font-bold tracking-tight text-[#143529] sm:text-2xl">
                        {feat.title}
                      </h3>
                      <p className="mt-3 text-base leading-relaxed text-[#5f726a]">
                        {feat.description}
                      </p>
                      <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-[#e3e9e6] bg-white p-3.5">
                        <Check size={16} className="mt-0.5 shrink-0 text-emerald-600" />
                        <p className="text-sm font-medium text-[#143529]">{feat.benefit}</p>
                      </div>
                    </div>

                    <div className={`lg:col-span-7 ${isReversed ? "lg:order-1" : ""}`}>
                      <FeaturePreview type={feat.id} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* SEÇÃO 4 — DEMONSTRAÇÃO DO SOFTWARE */}
        <section
          id="demonstracao"
          className="border-y border-[#e3e9e6] bg-white px-4 py-16 sm:px-6 sm:py-24"
        >
          <div className="mx-auto max-w-5xl">
            <div className="mx-auto max-w-2xl text-center">
              <p className="text-xs font-semibold uppercase tracking-widest text-emerald-700">
                Interface do produto
              </p>
              <h2 className="mt-2 text-2xl font-bold tracking-tight text-[#143529] sm:text-3xl">
                Veja o que acontece com seu dinheiro.
              </h2>
              <p className="mt-3 text-base text-[#5f726a]">
                Navegue pelas principais áreas do Melhorano para conhecer a organização da
                plataforma.
              </p>
            </div>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-2">
              {SHOWCASE_TABS.map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveTab(tab.id)}
                    className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium transition ${
                      active
                        ? "bg-[#143529] text-white shadow-xs"
                        : "border border-[#e3e9e6] bg-[#f8faf9] text-[#3b5248] hover:bg-[#eef3f0]"
                    }`}
                  >
                    <Icon size={16} />
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="mt-8">
              {activeTab === "dashboard" ? (
                <HeroDashboardPreview />
              ) : (
                <FeaturePreview type={activeTab} />
              )}
            </div>

            <div className="mt-8 text-center">
              <a
                href="#oferta"
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#143529] px-6 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#1d4a3a] sm:w-auto"
              >
                Quero ter mais clareza sobre meu dinheiro — R$ 49,90
                <ArrowRight size={16} />
              </a>
            </div>
          </div>
        </section>

        {/* NOVA SEÇÃO — PREPARAÇÃO FINANCEIRA PARA 2027 */}
        <section className="px-4 py-16 sm:px-6 sm:py-24">
          <div className="mx-auto max-w-5xl">
            <div className="rounded-3xl border border-[#e3e9e6] bg-white p-6 shadow-sm sm:p-10">
              <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
                <div className="lg:col-span-7">
                  <p className="text-xs font-semibold uppercase tracking-widest text-emerald-700">
                    Planejamento para o novo ano
                  </p>
                  <h2 className="mt-2 text-2xl font-bold tracking-tight text-[#143529] sm:text-3xl">
                    2027 está chegando. Seu planejamento financeiro está preparado?
                  </h2>
                  <div className="mt-4 space-y-3 text-sm leading-relaxed text-[#5f726a] sm:text-base">
                    <p>
                      Não sabemos exatamente quais desafios o próximo ano trará. Mas sabemos que
                      imprevistos acontecem, os preços mudam e o dinheiro precisa ser bem
                      administrado.
                    </p>
                    <p>
                      Ter clareza sobre o que entra, o que sai, o que você deve e o que pode guardar
                      faz diferença.
                    </p>
                    <p>
                      Com o Melhorano, você organiza sua vida financeira em um só lugar e acompanha
                      seu planejamento ao longo do ano.
                    </p>
                    <p className="font-semibold text-[#143529]">
                      Comece 2027 com mais clareza e controle.
                    </p>
                  </div>
                  <div className="mt-6">
                    <a
                      href={CHECKOUT_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={handleCheckoutClick}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-6 py-3.5 text-center text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 sm:w-auto"
                    >
                      Começar 2027 organizado — R$ 49,90
                      <ArrowRight size={16} />
                    </a>
                  </div>
                </div>

                <div className="space-y-3 lg:col-span-5">
                  {[
                    {
                      title: "Entradas e saídas",
                      desc: "Acompanhe o saldo do mês sem depender de anotações soltas.",
                    },
                    {
                      title: "Compromissos e parcelas",
                      desc: "Visualize o que já está comprometido antes de assumir novos gastos.",
                    },
                    {
                      title: "Metas ao longo do ano",
                      desc: "Acompanhe seus objetivos pessoais e familiares mês a mês.",
                    },
                  ].map((item) => (
                    <div
                      key={item.title}
                      className="rounded-2xl border border-[#e3e9e6] bg-[#f8faf9] p-4"
                    >
                      <h3 className="text-sm font-semibold text-[#143529]">{item.title}</h3>
                      <p className="mt-1 text-xs leading-relaxed text-[#5f726a]">{item.desc}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SEÇÃO 5 — BENEFÍCIOS */}
        <section className="px-4 py-16 sm:px-6 sm:py-24">
          <div className="mx-auto max-w-6xl">
            <div className="mx-auto max-w-2xl text-center">
              <h2 className="text-2xl font-bold tracking-tight text-[#143529] sm:text-3xl">
                Menos informações espalhadas. Mais controle sobre suas decisões.
              </h2>
            </div>

            <div className="mt-12 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[
                "Saiba quanto entra e quanto sai.",
                "Acompanhe seus compromissos.",
                "Organize seus cartões.",
                "Visualize sua situação financeira.",
                "Acompanhe suas metas.",
                "Consulte sua evolução.",
              ].map((benefit) => (
                <div
                  key={benefit}
                  className="flex items-center gap-3.5 rounded-2xl border border-[#e3e9e6] bg-white p-5 shadow-2xs"
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                    <Check size={18} />
                  </div>
                  <p className="text-sm font-semibold text-[#143529] sm:text-base">{benefit}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* SEÇÃO 6 — COMO FUNCIONA */}
        <section
          id="como-funciona"
          className="border-y border-[#e3e9e6] bg-white px-4 py-16 sm:px-6 sm:py-24"
        >
          <div className="mx-auto max-w-5xl">
            <div className="mx-auto max-w-2xl text-center">
              <p className="text-xs font-semibold uppercase tracking-widest text-emerald-700">
                Passo a passo
              </p>
              <h2 className="mt-2 text-2xl font-bold tracking-tight text-[#143529] sm:text-3xl">
                Você não precisa ser especialista em finanças para começar.
              </h2>
              <p className="mt-3 text-sm text-[#5f726a] sm:text-base">
                Os lançamentos são feitos manualmente por você, sem precisar conectar sua conta
                bancária.
              </p>
            </div>

            <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-3">
              {[
                {
                  step: "01",
                  title: "Crie seu acesso.",
                  desc: "Conclua sua assinatura anual e entre na plataforma com o mesmo e-mail utilizado na compra.",
                },
                {
                  step: "02",
                  title: "Registre suas informações financeiras.",
                  desc: "Cadastre suas contas, cartões, receitas, despesas e compromissos de acordo com a sua rotina.",
                },
                {
                  step: "03",
                  title: "Acompanhe sua organização em um só lugar.",
                  desc: "Consulte seu painel sempre que precisar e acompanhe sua evolução ao longo dos meses.",
                },
              ].map((item) => (
                <div
                  key={item.step}
                  className="rounded-2xl border border-[#e3e9e6] bg-[#f8faf9] p-6"
                >
                  <span className="text-xs font-bold tracking-widest text-emerald-700">
                    ETAPA {item.step}
                  </span>
                  <h3 className="mt-3 text-lg font-bold text-[#143529]">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#5f726a]">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* SEÇÃO 6.5 — PROVA DE PRODUTO */}
        <section className="px-4 pt-16 pb-4 sm:px-6 sm:pt-20">
          <div className="mx-auto max-w-5xl">
            <div className="mx-auto max-w-2xl text-center">
              <p className="text-xs font-semibold uppercase tracking-widest text-emerald-700">
                Na prática
              </p>
              <h2 className="mt-2 text-2xl font-bold tracking-tight text-[#143529] sm:text-3xl">
                O que você passa a enxergar logo nos primeiros acessos
              </h2>
              <p className="mt-3 text-base text-[#5f726a]">
                Sem planilhas complexas ou telas confusas: cada área do Melhorano foi desenhada para
                dar clareza rápida sobre o seu dinheiro.
              </p>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-3">
              {[
                {
                  title: "Visão consolidada das finanças",
                  desc: "Saiba exatamente o que tem em contas, o que entra no mês e o que ainda precisa pagar, sem depender de planilhas.",
                },
                {
                  title: "Controle de faturas, parcelas e compromissos",
                  desc: "Visualize compras parceladas no cartão e vencimentos mensais antes que virem surpresa no orçamento.",
                },
                {
                  title: "Acesso pelo celular e computador",
                  desc: "Acompanhe suas finanças pelo navegador ou instale como aplicativo (PWA) na tela inicial do celular.",
                },
              ].map((item) => (
                <div
                  key={item.title}
                  className="rounded-2xl border border-[#e3e9e6] bg-white p-6 shadow-2xs"
                >
                  <h3 className="text-base font-semibold text-[#143529]">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#5f726a]">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* SEÇÃO 6.8 — DEPOIMENTOS */}
        <section className="px-4 py-16 sm:px-6 sm:py-24">
          <div className="mx-auto max-w-6xl">
            <div className="mx-auto max-w-2xl text-center">
              <p className="text-xs font-semibold uppercase tracking-widest text-emerald-700">
                Experiências reais
              </p>
              <h2 className="mt-2 text-2xl font-bold tracking-tight text-[#143529] sm:text-3xl">
                Exemplos de uso no dia a dia
              </h2>
              <p className="mt-3 text-base text-[#5f726a]">
                Conversas ilustrativas mostrando situações comuns de quem troca anotações soltas por
                um controle financeiro mais claro.
              </p>
            </div>

            <div className="mt-10 flex gap-4 overflow-x-auto pb-2 snap-x snap-mandatory sm:grid sm:grid-cols-2 sm:gap-6 sm:overflow-visible sm:pb-0 lg:mx-auto lg:max-w-4xl">
              {[
                { src: "/depoimentos/depoimento-1.jpg", alt: "Exemplo ilustrativo de uso do Melhorano 1" },
                { src: "/depoimentos/depoimento-2.jpg", alt: "Exemplo ilustrativo de uso do Melhorano 2" },
                { src: "/depoimentos/depoimento-3.jpg", alt: "Exemplo ilustrativo de uso do Melhorano 3" },
                { src: "/depoimentos/depoimento-4.jpg", alt: "Exemplo ilustrativo de uso do Melhorano 4" },
              ].map((item) => (
                <div
                  key={item.src}
                  className="w-[82vw] max-w-[320px] shrink-0 snap-center overflow-hidden rounded-2xl border border-[#e3e9e6] bg-white shadow-xs sm:w-auto sm:max-w-none"
                >
                  <img
                    src={item.src}
                    alt={item.alt}
                    width={720}
                    height={1100}
                    loading="lazy"
                    className="h-auto w-full object-cover"
                  />
                </div>
              ))}
            </div>

            <div className="mt-10 text-center">
              <a
                href={CHECKOUT_URL}
                target="_blank"
                rel="noopener noreferrer"
                onClick={handleCheckoutClick}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-7 py-3.5 text-center text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 sm:w-auto"
              >
                Garantir meu acesso por R$ 49,90
                <ArrowRight size={16} />
              </a>
            </div>
          </div>
        </section>

        {/* SEÇÃO 7 — OFERTA */}
        <section id="oferta" className="px-4 py-16 sm:px-6 sm:py-24">
          <div className="mx-auto max-w-3xl">
            <div className="overflow-hidden rounded-3xl border border-[#143529]/15 bg-white shadow-[0_24px_60px_-15px_rgba(20,53,41,0.12)]">
              <div className="bg-[#143529] px-6 py-8 text-center text-white sm:px-10 sm:py-10">
                <p className="text-xs font-semibold uppercase tracking-widest text-emerald-300">
                  Acesso anual ao software
                </p>
                <h2 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
                  Comece a organizar sua vida financeira.
                </h2>
                <div className="mt-6 flex items-baseline justify-center gap-2">
                  <span className="text-4xl font-bold tracking-tight sm:text-5xl">R$ 49,90</span>
                </div>
                <p className="mt-2 text-sm font-medium text-emerald-100/90">
                  Pagamento único • Sem mensalidade • 12 meses de acesso
                </p>
                <p className="mt-1 text-xs text-emerald-200/80">
                  Equivalente aproximado a R$ 4,16/mês (não é cobrança mensal)
                </p>
              </div>

              <div className="p-6 sm:p-10">
                <ul className="space-y-3.5 text-sm text-[#143529] sm:text-base">
                  {[
                    "Acesso ao Melhorano por 12 meses.",
                    "Recursos de organização financeira disponíveis no produto.",
                    "Acompanhamento de receitas e despesas.",
                    "Organização de contas e cartões.",
                    "Metas e evolução financeira.",
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-3">
                      <Check size={18} className="mt-0.5 shrink-0 text-emerald-600" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>

                <div className="mt-7 rounded-2xl border border-emerald-200/80 bg-emerald-50/60 p-5">
                  <div className="flex items-start gap-3">
                    <ShieldCheck size={20} className="mt-0.5 shrink-0 text-emerald-700" />
                    <div>
                      <h3 className="text-sm font-bold text-[#143529] sm:text-base">
                        30 dias de garantia
                      </h3>
                      <p className="mt-1.5 text-xs leading-relaxed text-[#3b5248] sm:text-sm">
                        Por lei, você já tem direito a 7 dias para se arrepender de uma compra
                        online. No Melhorano, esse prazo é ampliado para 30 dias totais de garantia:
                        se não ficar satisfeito dentro desse período, basta solicitar seu reembolso.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-6">
                  <a
                    href={CHECKOUT_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={handleCheckoutClick}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-6 py-4 text-center text-base font-semibold whitespace-nowrap text-white shadow-sm transition hover:bg-emerald-700"
                  >
                    Quero usar o Melhorano
                    <ArrowRight size={18} />
                  </a>
                </div>

                <div className="mt-4 flex items-center justify-center gap-2 text-xs text-[#5f726a]">
                  <ShieldCheck size={15} className="text-emerald-700" />
                  <span>Pagamento seguro processado pela Cakto</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SEÇÃO 8 — PERGUNTAS FREQUENTES */}
        <section
          id="faq"
          className="border-t border-[#e3e9e6] bg-white px-4 py-16 sm:px-6 sm:py-24"
        >
          <div className="mx-auto max-w-3xl">
            <div className="text-center">
              <p className="text-xs font-semibold uppercase tracking-widest text-emerald-700">
                Perguntas frequentes
              </p>
              <h2 className="mt-2 text-2xl font-bold tracking-tight text-[#143529] sm:text-3xl">
                Dúvidas comuns sobre o Melhorano
              </h2>
            </div>

            <div className="mt-10 divide-y divide-[#e3e9e6] rounded-2xl border border-[#e3e9e6] bg-[#f8faf9]">
              {FAQS.map((faq, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={faq.q} className="px-5 py-4 sm:px-6">
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      className="flex w-full items-center justify-between gap-4 text-left text-sm font-semibold text-[#143529] sm:text-base"
                      aria-expanded={isOpen}
                    >
                      <span>{faq.q}</span>
                      <ChevronDown
                        size={18}
                        className={`shrink-0 text-[#5f726a] transition-transform ${
                          isOpen ? "rotate-180" : ""
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <p className="mt-3 text-sm leading-relaxed text-[#5f726a]">{faq.a}</p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* SEÇÃO 9 — CTA FINAL */}
        <section className="bg-[#143529] px-4 py-16 text-white sm:px-6 sm:py-20">
          <div className="mx-auto max-w-3xl text-center">
            <h2 className="text-2xl font-bold tracking-tight sm:text-4xl">
              Tenha mais clareza sobre sua vida financeira.
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-base text-emerald-100/85">
              Comece a organizar suas informações e acompanhe seu dinheiro com mais consciência.
            </p>
            <div className="mt-8">
              <a
                href={CHECKOUT_URL}
                target="_blank"
                rel="noopener noreferrer"
                onClick={handleCheckoutClick}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-7 py-4 text-base font-semibold text-white transition hover:bg-emerald-500 sm:w-auto"
              >
                Começar com o Melhorano — R$ 49,90
                <ArrowRight size={18} />
              </a>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-[#e3e9e6] bg-[#f8faf9] px-4 py-10 sm:px-6">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-6 sm:flex-row">
          <div className="flex items-center gap-3">
            <img src="/logo-melhorano.svg" alt="Melhorano" className="h-7 w-auto object-contain" />
            <span className="text-xs text-[#5f726a]">
              © {new Date().getFullYear()} Melhorano. Todos os direitos reservados.
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-5 text-xs font-medium text-[#5f726a]">
            <button
              type="button"
              onClick={() => setLegalModal("privacy")}
              className="transition hover:text-[#143529]"
            >
              Política de Privacidade
            </button>
            <button
              type="button"
              onClick={() => setLegalModal("terms")}
              className="transition hover:text-[#143529]"
            >
              Termos de Uso
            </button>
            <Link to="/login" className="transition hover:text-[#143529]">
              Acessar plataforma
            </Link>
          </div>
        </div>
      </footer>

      {/* Legal Modal */}
      {legalModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[80vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#e3e9e6] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#e3e9e6] pb-3">
              <h3 className="text-lg font-bold text-[#143529]">
                {legalModal === "privacy" ? "Política de Privacidade" : "Termos de Uso"}
              </h3>
              <button
                type="button"
                onClick={() => setLegalModal(null)}
                className="rounded-lg p-1.5 text-[#5f726a] hover:bg-[#f6f8f7] hover:text-[#143529]"
                aria-label="Fechar"
              >
                <X size={18} />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-sm leading-relaxed text-[#5f726a]">
              {legalModal === "privacy" ? (
                <>
                  <p>
                    O Melhorano respeita a privacidade dos seus dados financeiros. As informações
                    registradas na plataforma são utilizadas exclusivamente para exibir sua própria
                    organização financeira pessoal ou familiar.
                  </p>
                  <p>
                    O Melhorano não solicita senhas bancárias, não realiza acesso automático a
                    instituições financeiras e não comercializa dados pessoais de usuários.
                  </p>
                </>
              ) : (
                <>
                  <p>
                    O Melhorano é um software de organização financeira pessoal e familiar
                    disponibilizado mediante licença anual (12 meses de acesso).
                  </p>
                  <p>
                    A plataforma tem finalidade exclusivamente organizacional e não presta serviços
                    bancários, consultoria financeira ou recomendações de investimento.
                  </p>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
