import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { tokenStatus } from "@/lib/integration/moloni";
import { formatDuration, formatLogTime, timeAgo } from "@/lib/format";
import type { IntegrationLog } from "@/generated/prisma/client";
import { AdminHeader, StatusPill, tableHead } from "@/components/admin/ui";
import { SparkleIcon } from "@/components/ui/icons";
import { canRetry, markResolved, retryLog, syncCatalogNow, testMoloni, testSap } from "./actions";

export const metadata: Metadata = { title: "Integração" };

// Cor da etiqueta de cada sistema (como no mockup)
const SYSTEM_STYLE: Record<string, string> = { SAP: "bg-aquatico-tint", Moloni: "bg-citrico-tint", IA: "bg-gourmand-tint" };

const FILTERS = [
  { value: "todos", label: "Todos" },
  { value: "erros", label: "Erros" },
  { value: "sap", label: "SAP" },
  { value: "moloni", label: "Moloni" },
];

const card = "flex flex-col gap-2.5 rounded-3xl bg-white p-5.5";
const smallButton = "btn-lift h-11 cursor-pointer rounded-full bg-ink px-4 text-[13px] font-bold text-white";
const COLS = "grid grid-cols-[0.8fr_0.8fr_2.4fr_1fr_1fr_0.7fr] items-center gap-2";

export default function IntegracaoPage({ searchParams }: PageProps<"/admin/integracao">) {
  return (
    <>
      <AdminHeader kicker="Cada chamada da loja ao SAP e ao Moloni fica registada aqui." title="Monitor de integração" />
      <Suspense fallback={<p className="text-sm text-muted">A carregar registos…</p>}>
        <Monitor searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Monitor({ searchParams }: { searchParams: PageProps<"/admin/integracao">["searchParams"] }) {
  await connection();
  const sp = await searchParams;
  const filter = typeof sp.filtro === "string" ? sp.filtro : "todos";
  const selectedId = typeof sp.id === "string" ? sp.id : null;

  const where =
    filter === "erros" ? { status: "Erro" } : filter === "sap" ? { system: "SAP" } : filter === "moloni" ? { system: "Moloni" } : {};

  const startOfDay = new Date(new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Lisbon" }) + "T00:00:00");
  const [logs, errorCount, lastSap, lastMoloni, aiToday] = await Promise.all([
    db.integrationLog.findMany({ where, orderBy: { createdAt: "desc" }, take: 100 }),
    db.integrationLog.count({ where: { status: "Erro" } }),
    db.integrationLog.findFirst({ where: { system: "SAP" }, orderBy: { createdAt: "desc" } }),
    db.integrationLog.findFirst({ where: { system: "Moloni" }, orderBy: { createdAt: "desc" } }),
    // Pedidos ao Gemini (assistente da loja e analista) registados hoje
    db.integrationLog.count({ where: { system: "IA", createdAt: { gte: startOfDay } } }),
  ]);
  const selected = (selectedId && (await db.integrationLog.findUnique({ where: { id: selectedId } }))) || logs[0] || null;
  const now = new Date();
  const token = tokenStatus();
  const index = selected ? logs.findIndex((l) => l.id === selected.id) : -1;
  const neighbour = (step: number) => {
    const l = index >= 0 ? logs[index + step] : undefined;
    return l ? href({ id: l.id }) : null;
  };

  const href = (params: { filtro?: string; id?: string }) => {
    const q = new URLSearchParams();
    const f = params.filtro ?? filter;
    if (f !== "todos") q.set("filtro", f);
    if (params.id) q.set("id", params.id);
    const s = q.toString();
    return `/admin/integracao${s ? `?${s}` : ""}`;
  };

  return (
    <>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(240px,100%),1fr))] gap-4">
        <div className={card}>
          <SystemHeader name="SAP S/4HANA" log={lastSap} />
          <span className="text-sm text-muted">OData v2 · produtos, stock e preços</span>
          <span className="text-sm text-muted">
            {lastSap ? `Última chamada ${timeAgo(lastSap.createdAt, now)}` : "Ainda sem chamadas registadas"}
          </span>
          <div className="flex flex-wrap gap-2">
            <form action={syncCatalogNow}><button type="submit" className={smallButton}>Sincronizar catálogo</button></form>
            <form action={testSap}><button type="submit" className={smallButton}>Testar ligação</button></form>
          </div>
        </div>
        <div className={card}>
          <SystemHeader name="Moloni" log={lastMoloni} />
          <span className="text-sm text-muted">API REST · OAuth2</span>
          <span className="text-sm text-muted">
            {token && token.expiresInMs > 0
              ? `Token válido · renova-se automaticamente daqui a ${Math.round(token.expiresInMs / 60000)} min`
              : "Sem token ativo (é pedido na próxima chamada)"}
          </span>
          <div><form action={testMoloni}><button type="submit" className={smallButton}>Testar ligação</button></form></div>
        </div>
        <div className="flex flex-col gap-2.5 rounded-3xl bg-violeta p-5.5 text-white">
          <div className="flex items-center justify-between gap-2">
            <span className="font-display text-xl font-extrabold">Assistente IA</span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-lima px-2.5 py-1 text-xs font-extrabold text-ink"><SparkleIcon size={12} />Gemini</span>
          </div>
          <span className="text-sm text-violeta-claro">API Routes /api/recomendar e /api/admin/analista</span>
          <span className="text-sm text-violeta-claro">{aiToday} {aiToday === 1 ? "pedido registado" : "pedidos registados"} hoje</span>
        </div>
      </div>

      <nav aria-label="Filtrar registos" className="flex flex-wrap gap-2">
        {FILTERS.map((f) => {
          const on = f.value === filter;
          return (
            <Link
              key={f.value}
              href={href({ filtro: f.value })}
              aria-current={on ? "page" : undefined}
              className={`btn-lift flex h-11 items-center rounded-full px-4.5 text-sm font-bold ${on ? "bg-ink text-white" : "bg-white"}`}
            >
              {f.value === "erros" ? `Erros · ${errorCount}` : f.label}
            </Link>
          );
        })}
      </nav>

      <div className="flex flex-wrap items-start gap-4">
        <section aria-label="Registo de chamadas" className="min-w-0 flex-[999_1_560px] overflow-x-auto rounded-3xl bg-white p-3">
          {logs.length === 0 ? (
            <p className="p-6 text-sm text-muted">Sem registos para este filtro.</p>
          ) : (
            <div className="flex min-w-[720px] flex-col gap-0.5">
              <div className={`${COLS} px-3 py-2.5 ${tableHead}`}>
                <span>Hora</span><span>Sistema</span><span>Operação</span><span>Referência</span><span>Estado</span><span>Tempo</span>
              </div>
              {logs.map((l) => {
                const on = l.id === selected?.id;
                return (
                  // A linha toda é um link: abre o detalhe ao lado
                  <Link
                    key={l.id}
                    href={href({ id: l.id })}
                    scroll={false}
                    aria-current={on ? "true" : undefined}
                    aria-label={`${formatLogTime(l.createdAt, now)}, ${l.system}, ${l.operation}, ${l.status}`}
                    className={`${COLS} rounded-[14px] px-3 py-2.5 text-sm transition-colors ${on ? "bg-[#F1ECFF] ring-2 ring-violeta ring-inset" : "hover:bg-[#F7F4FF]"}`}
                  >
                    <span className="font-mono text-[13px] tabular-nums">{formatLogTime(l.createdAt, now)}</span>
                    <span><span className={`rounded-full px-2.5 py-1 text-xs font-extrabold ${SYSTEM_STYLE[l.system] ?? "bg-nevoa"}`}>{l.system}</span></span>
                    <span className="truncate font-mono text-[13px]" title={l.operation}>{l.operation}</span>
                    <span className="truncate font-bold">{l.reference ?? "—"}</span>
                    <span><StatusPill status={l.status} kind="log" /></span>
                    <span className="text-muted tabular-nums">{formatDuration(l.durationMs)}</span>
                  </Link>
                );
              })}
            </div>
          )}
        </section>

        {selected && (
          <LogDetail
            log={selected}
            // Navegação no detalhe: registo mais recente / mais antigo dentro do filtro atual
            newer={neighbour(-1)}
            older={neighbour(1)}
          />
        )}
      </div>
    </>
  );
}

async function LogDetail({ log, newer, older }: { log: IntegrationLog; newer: string | null; older: string | null }) {
  const retryable = log.status === "Erro" && (await canRetry(log.retryAction));
  return (
    // sticky: o detalhe fica visível enquanto se percorre a lista
    <aside aria-label="Detalhe do registo" className="sticky top-4 flex max-h-[calc(100vh-2rem)] min-w-0 flex-[1_1_340px] flex-col gap-3.5 overflow-y-auto rounded-3xl bg-white p-6">
      <nav aria-label="Navegar nos registos" className="flex justify-between gap-2 text-[13px] font-bold">
        {newer ? <Link href={newer} scroll={false} className="text-link hover:underline">← Mais recente</Link> : <span className="text-muted">← Mais recente</span>}
        {older ? <Link href={older} scroll={false} className="text-link hover:underline">Mais antigo →</Link> : <span className="text-muted">Mais antigo →</span>}
      </nav>
      <div className="flex items-center justify-between gap-2.5">
        <h2 className="font-display text-[22px] font-extrabold tracking-[-0.02em]">{log.system} · {log.reference ?? "—"}</h2>
        <StatusPill status={log.status} kind="log" />
      </div>
      <span className="font-mono text-[13px] break-all text-muted">{log.operation} · {formatDuration(log.durationMs)}</span>
      {log.message && <p className="text-sm leading-relaxed whitespace-pre-line">{log.message}</p>}
      <span className={tableHead}>Resposta</span>
      <pre className="max-h-80 overflow-auto rounded-2xl bg-ink p-4 font-mono text-xs leading-relaxed break-all whitespace-pre-wrap text-violeta-claro">
        {log.response || "(sem corpo de resposta)"}
      </pre>
      {log.status === "Erro" && (
        <>
          {/* TODO: "Explicar com IA" do mockup. Falta decidir como enviar o erro ao Gemini sem
              dados pessoais (a resposta pode trazer nomes ou NIF), como o analista já garante. */}
          <button type="button" disabled className="flex h-12 items-center justify-center gap-2 rounded-full border-2 border-violeta text-sm font-extrabold text-link opacity-50">
            <SparkleIcon /> Explicar com IA (em breve)
          </button>
          {retryable && (
            <form action={retryLog}>
              <input type="hidden" name="id" value={log.id} />
              <button type="submit" className="btn-lift h-12.5 w-full cursor-pointer rounded-full bg-ink text-[15px] font-bold text-white">
                Tentar novamente
              </button>
            </form>
          )}
          {/* Para erros já corrigidos por fora (ex.: .env) ou que não interessa repetir */}
          <form action={markResolved}>
            <input type="hidden" name="id" value={log.id} />
            <button type="submit" className="btn-lift h-11 w-full cursor-pointer rounded-full border-2 border-ink text-sm font-bold">
              Marcar como resolvido
            </button>
          </form>
        </>
      )}
      {/* Registo de uma encomenda (referência "#1048"): atalho para a encomenda */}
      {/^#\d+$/.test(log.reference ?? "") && (
        <Link href={`/admin/encomendas?id=${log.reference!.slice(1)}`} className="inline-flex min-h-11 items-center text-sm font-bold text-link hover:underline">
          Abrir a encomenda {log.reference}
        </Link>
      )}
    </aside>
  );
}

function SystemHeader({ name, log }: { name: string; log: IntegrationLog | null }) {
  const state = !log
    ? ["bg-nevoa text-muted", "bg-muted", "Sem dados"]
    : log.status === "Erro"
      ? ["bg-erro-bg text-erro", "bg-erro", "Com erro"]
      : ["bg-entregue-bg text-entregue", "bg-em-stock", "Ligado"];
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="font-display text-xl font-extrabold">{name}</span>
      <span className={`inline-flex items-center gap-2 rounded-full px-2.5 py-1 text-xs font-extrabold ${state[0]}`}>
        <span className={`size-2 rounded-full ${state[1]}`} aria-hidden />
        {state[2]}
      </span>
    </div>
  );
}
