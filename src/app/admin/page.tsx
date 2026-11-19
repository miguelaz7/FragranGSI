import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { getCatalog } from "@/lib/catalog";
import { dayKey, formatDayMonth, formatEur, formatLongDate, timeAgo } from "@/lib/format";
import { SalesChart } from "@/components/admin/SalesChart";
import { DemoDataNotice } from "@/components/admin/DemoDataNotice";
import { CartsPanel, CatalogHealth, IntegrationHealth } from "@/components/admin/DashboardPanels";
import { AskButton } from "@/components/admin/AnalystChat";
import { AdminHeader, Avatar, InvoicePill, StatusPill, adminCard, adminCardTitle, tableHead } from "@/components/admin/ui";
import { SparkleIcon } from "@/components/ui/icons";
import { syncCatalogNow } from "./integracao/actions";

export const metadata: Metadata = { title: "Dashboard" };

const DAY = 24 * 60 * 60 * 1000;

/** "Bom dia" / "Boa tarde" / "Boa noite", pela hora de Lisboa. */
function greeting(now: Date) {
  const h = Number(now.toLocaleString("pt-PT", { timeZone: "Europe/Lisbon", hour: "2-digit", hourCycle: "h23" }));
  return h < 12 ? "Bom dia" : h < 20 ? "Boa tarde" : "Boa noite";
}

export default function DashboardPage() {
  // O conteúdo é lido da BD a cada pedido; enquanto chega, mostra-se só o título
  return (
    <Suspense fallback={<AdminHeader kicker="A carregar…" title="Dashboard" />}>
      <Dashboard />
    </Suspense>
  );
}

async function Dashboard() {
  await connection();
  const now = new Date();
  const today = dayKey(now);

  // Encomendas dos últimos 8 dias (7 para o gráfico + ontem para comparar)
  const since = new Date(now.getTime() - 8 * DAY);
  const [recentOrders, toShip, toShipOld, integrationErrors, latestOrders, lastSap, lastMoloni] = await Promise.all([
    db.order.findMany({ where: { createdAt: { gte: since } }, select: { total: true, createdAt: true, invoiceStatus: true } }),
    db.order.count({ where: { status: "Pendente" } }),
    db.order.count({ where: { status: "Pendente", createdAt: { lt: new Date(now.getTime() - DAY) } } }),
    db.integrationLog.count({ where: { status: "Erro" } }),
    db.order.findMany({ orderBy: { createdAt: "desc" }, take: 5, include: { user: { select: { name: true } } } }),
    db.integrationLog.findFirst({ where: { system: "SAP" }, orderBy: { createdAt: "desc" } }),
    db.integrationLog.findFirst({ where: { system: "Moloni" }, orderBy: { createdAt: "desc" } }),
  ]);

  // Soma e n.º de encomendas por dia (hora de Lisboa)
  const byDay = new Map<string, { value: number; count: number }>();
  for (const o of recentOrders) {
    const k = dayKey(o.createdAt);
    const cur = byDay.get(k) ?? { value: 0, count: 0 };
    byDay.set(k, { value: cur.value + o.total, count: cur.count + 1 });
  }
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = new Date(now.getTime() - (6 - i) * DAY);
    const d = byDay.get(dayKey(date)) ?? { value: 0, count: 0 };
    return { label: i === 6 ? "Hoje" : formatDayMonth(date), ...d };
  });
  const salesToday = days[6].value;
  const salesYesterday = days[5].value;
  const change = salesYesterday > 0 ? Math.round(((salesToday - salesYesterday) / salesYesterday) * 100) : null;
  const invoicesToday = recentOrders.filter((o) => o.invoiceStatus === "emitida" && dayKey(o.createdAt) === today).length;

  // Resumo do dia, escrito a partir dos mesmos números (sem IA: não inventa nada).
  // A versão com IA pede-se ao analista (botão), que usa o resumo agregado sem dados pessoais.
  const changeText = change === null ? "" : change >= 0 ? `, mais ${change}% do que ontem` : `, menos ${Math.abs(change)}% do que ontem`;
  const summaryTitle =
    integrationErrors > 0
      ? `${integrationErrors} ${integrationErrors === 1 ? "ponto" : "pontos"} de integração a resolver.`
      : toShip > 0
        ? `${toShip} ${toShip === 1 ? "encomenda" : "encomendas"} à espera de envio.`
        : "Tudo em dia por agora.";
  const summaryText = [
    `Hoje entraram ${days[6].count} ${days[6].count === 1 ? "encomenda" : "encomendas"} (${formatEur(salesToday)})${changeText}.`,
    toShip > 0 && `${toShip} por enviar${toShipOld > 0 ? `, ${toShipOld} há mais de 24 h` : ""}.`,
    integrationErrors > 0 && `Há ${integrationErrors} ${integrationErrors === 1 ? "erro" : "erros"} no monitor de integração.`,
  ]
    .filter(Boolean)
    .join(" ");

  const sapDown = lastSap?.status === "Erro";
  const moloniDown = lastMoloni?.status === "Erro";
  const systemsText = !lastSap && !lastMoloni ? "Sem chamadas registadas" : sapDown || moloniDown
    ? `Erro na última chamada: ${[sapDown && "SAP", moloniDown && "Moloni"].filter(Boolean).join(" e ")}`
    : "SAP e Moloni ligados";

  const kpis = [
    { label: "Vendas hoje", value: formatEur(salesToday), note: change === null ? "Sem vendas ontem" : `${change >= 0 ? "▲" : "▼"} ${Math.abs(change)}% vs. ontem`, tint: change !== null && change < 0 ? "bg-erro-bg" : "bg-entregue-bg", href: "/admin/encomendas" },
    { label: "Encomendas por enviar", value: String(toShip), note: toShipOld > 0 ? `${toShipOld} há mais de 24 h` : "Nenhuma atrasada", tint: "bg-pendente-bg", href: "/admin/encomendas?estado=Pendente" },
    { label: "Faturas emitidas hoje", value: String(invoicesToday), note: "Via Moloni", tint: "bg-gourmand-tint", href: "/admin/encomendas" },
    { label: "Erros de integração", value: String(integrationErrors), note: integrationErrors ? "Rever agora" : "Sem erros", tint: integrationErrors ? "bg-erro-bg" : "bg-entregue-bg", href: "/admin/integracao?filtro=erros", bad: integrationErrors > 0 },
  ];

  return (
    <>
      <AdminHeader kicker={formatLongDate(now)} title={`${greeting(now)}, equipa.`}>
        <span className="inline-flex h-11 items-center gap-2.5 rounded-full bg-white px-4 text-sm font-bold" title={[lastSap && `SAP ${timeAgo(lastSap.createdAt, now)}`, lastMoloni && `Moloni ${timeAgo(lastMoloni.createdAt, now)}`].filter(Boolean).join(" · ")}>
          <span aria-hidden className={`size-2.5 rounded-full ${sapDown || moloniDown ? "bg-erro" : lastSap || lastMoloni ? "animate-live bg-em-stock" : "bg-muted"}`} />
          {systemsText}
        </span>
        {/* Mesma ação do monitor de integração (clientes em rascunho + catálogo) */}
        <form action={syncCatalogNow}>
          <button type="submit" className="btn-lift h-11 cursor-pointer rounded-full bg-ink px-4.5 text-sm font-bold text-white">Sincronizar agora</button>
        </form>
      </AdminHeader>

      <Suspense>
        <DemoDataNotice offerCreate />
      </Suspense>

      <section aria-labelledby="resumo" className="relative flex flex-wrap items-center gap-x-7 gap-y-5 overflow-hidden rounded-card bg-violeta p-7 text-white">
        <span aria-hidden className="absolute -top-20 -right-15 size-60 rounded-full bg-[#6A42FF]" />
        <div className="relative flex flex-[1_1_520px] flex-col gap-3">
          <span className="inline-flex items-center gap-1.5 self-start rounded-full bg-lima px-3 py-1.5 text-xs font-extrabold text-ink">
            <SparkleIcon size={12} /> Resumo do dia
          </span>
          <h2 id="resumo" className="font-display text-[28px] leading-[1.1] font-extrabold tracking-[-0.02em]">{summaryTitle}</h2>
          <p className="max-w-[780px] text-base leading-relaxed text-violeta-claro">{summaryText}</p>
          <span className="text-[13px] text-violeta-claro">Calculado agora a partir das encomendas e do registo de integração.</span>
        </div>
        <div className="relative flex flex-wrap gap-2.5">
          {integrationErrors > 0 && (
            <Link href="/admin/integracao?filtro=erros" className="btn-lift inline-flex h-12 items-center rounded-full bg-lima px-5 text-[15px] font-bold text-ink">
              Resolver erros ({integrationErrors})
            </Link>
          )}
          <AskButton
            question="Faz-me um resumo do dia de hoje: vendas, encomendas por enviar, stock baixo e erros de integração."
            label={<><SparkleIcon /> Pedir resumo à IA</>}
            className="btn-lift inline-flex h-12 cursor-pointer items-center gap-2 rounded-full border-2 border-white px-5 text-[15px] font-bold disabled:opacity-60"
          />
        </div>
      </section>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(220px,100%),1fr))] gap-4">
        {kpis.map((k) => (
          <Link key={k.label} href={k.href} className={`btn-lift flex flex-col gap-3 rounded-3xl bg-white p-5.5 ${k.bad ? "ring-2 ring-floral ring-inset" : ""}`}>
            <span className="text-sm font-bold text-muted">{k.label}</span>
            <span className={`font-display text-[40px] leading-none font-extrabold tracking-[-0.03em] ${k.bad ? "text-erro" : ""}`}>{k.value}</span>
            <span className={`self-start rounded-full px-2.5 py-1 text-xs font-extrabold ${k.tint}`}>{k.note}</span>
          </Link>
        ))}
      </div>

      <div className="flex flex-wrap items-stretch gap-4">
        <section aria-labelledby="vendas7" className={`${adminCard} min-w-0 flex-[2_1_460px] gap-4.5`}>
          <SalesChart days={days} />
        </section>
        <section aria-labelledby="stockbaixo" className={`${adminCard} min-w-0 flex-[1_1_300px]`}>
          <div className="flex items-baseline justify-between gap-2">
            <h2 id="stockbaixo" className={adminCardTitle}>Stock baixo</h2>
            <span className="text-[13px] text-muted">stock vendável (Moloni)</span>
          </div>
          {/* Bloco à parte: se o SAP estiver lento, o resto do dashboard não espera */}
          <Suspense fallback={<p className="text-sm text-muted">A ler o catálogo…</p>}>
            <LowStock />
          </Suspense>
        </section>
      </div>

      <section aria-labelledby="ultimas" className={`${adminCard} gap-3`}>
        <div className="flex items-center justify-between gap-2">
          <h2 id="ultimas" className={adminCardTitle}>Últimas encomendas</h2>
          <Link href="/admin/encomendas" className="inline-flex min-h-11 items-center text-sm font-bold text-link hover:underline">Ver todas</Link>
        </div>
        {latestOrders.length === 0 ? (
          <p className="text-sm text-muted">Ainda não há encomendas.</p>
        ) : (
          <div className="overflow-x-auto">
            <div className="flex min-w-[680px] flex-col">
              <div className={`grid grid-cols-[0.8fr_2fr_1fr_1fr_1.2fr] gap-2 px-3 py-2 ${tableHead}`}>
                <span>N.º</span><span>Cliente</span><span>Total</span><span>Estado</span><span>Fatura</span>
              </div>
              {latestOrders.map((o) => (
                <Link
                  key={o.id}
                  href={`/admin/encomendas?id=${o.id}`}
                  className="grid grid-cols-[0.8fr_2fr_1fr_1fr_1.2fr] items-center gap-2 rounded-[14px] px-3 py-2.5 text-sm transition-colors hover:bg-[#F7F4FF]"
                >
                  <span className="font-extrabold">#{o.id}</span>
                  <span className="flex items-center gap-2.5"><Avatar name={o.user.name} />{o.user.name}</span>
                  <span className="font-bold">{formatEur(o.total)}</span>
                  <span><StatusPill status={o.status} /></span>
                  <span><InvoicePill status={o.invoiceStatus} number={o.moloniDocumentNo} /></span>
                </Link>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Painéis que já existiam: catálogo (SAP + Moloni), carrinhos e saúde da integração */}
      <section aria-labelledby="catalogo" className={adminCard}>
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="catalogo" className={adminCardTitle}>Catálogo e stock <span className="font-sans text-sm font-normal text-muted">(SAP)</span></h2>
          <Link href="/admin/produtos" className="text-sm font-bold text-link hover:underline">Ver produtos</Link>
        </div>
        <Suspense fallback={<p className="text-sm text-muted">A ler o catálogo do SAP…</p>}>
          <CatalogHealth />
        </Suspense>
      </section>

      <div className="flex flex-wrap items-start gap-4">
        <Suspense fallback={<p className="text-sm text-muted">A carregar carrinhos…</p>}>
          <CartsPanel now={now} />
        </Suspense>
        <Suspense fallback={<p className="text-sm text-muted">A carregar integração…</p>}>
          <IntegrationHealth now={now} />
        </Suspense>
      </div>
    </>
  );
}

// Perfumes esgotados ou com poucas unidades (catálogo em cache, stock vendável do Moloni)
async function LowStock() {
  let catalog;
  try {
    catalog = await getCatalog();
  } catch {
    return <p className="text-sm font-semibold text-erro">Não foi possível ler o catálogo. Ver o monitor de integração.</p>;
  }
  const low = catalog.filter((p) => p.stockStatus !== "ok").sort((a, b) => a.stock - b.stock);
  if (low.length === 0) return <p className="text-sm text-muted">Todos os perfumes têm stock suficiente.</p>;
  const scale = 20; // a barra enche-se com 20 unidades
  return (
    <ul className="flex flex-col gap-3.5">
      {low.map((p) => {
        const out = p.stock <= 0;
        return (
          <li key={p.sapProduct} className="flex flex-col gap-2">
            <div className="flex justify-between gap-2 text-sm">
              <Link href={`/admin/produtos/${encodeURIComponent(p.sapProduct)}`} className="font-bold hover:text-violeta">
                {p.name}{p.info && ` · ${p.info.sizeMl} ml`}
              </Link>
              <span className={`font-extrabold ${out ? "text-erro" : "text-[#B45309]"}`}>{out ? "Esgotado" : `${p.stock} un.`}</span>
            </div>
            <div aria-hidden className="h-2 overflow-hidden rounded-full bg-[#EEE9F6]">
              <div className={`h-full rounded-full ${out ? "bg-erro" : "bg-[#B45309]"}`} style={{ width: `${Math.min(100, (Math.max(p.stock, 0) / scale) * 100)}%` }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
