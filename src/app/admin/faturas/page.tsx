import type { Metadata } from "next";
import Link from "next/link";
import Form from "next/form";
import { Suspense } from "react";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { dayKey, formatEur } from "@/lib/format";
import { listSapInvoices, type SapInvoiceSummary } from "@/lib/integration/sap-invoices";
import { parseSort, sortRows, type Sort } from "@/lib/sort";
import { AdminHeader, Avatar, SortLink, ariaSort, adminCard, adminCardTitle, tableHead } from "@/components/admin/ui";
import { SearchIcon } from "@/components/ui/icons";
import { retrySale } from "../encomendas/actions";

export const metadata: Metadata = { title: "Faturas" };

// Faturas da loja. A lista vem do SAP (cabeçalhos das faturas criadas pelo robô, com a
// referência "LOJA-<id>"); o nome do cliente vem da encomenda na BD. Se o SAP falhar,
// mostra as faturas que a BD conhece, só com o total. Em cima: as encomendas que ainda não
// têm fatura (em curso ou com erro, com "Tentar novamente").
// URL: ?q=90000243|113|nome  ?ordem=total&dir=desc

type Search = Promise<Record<string, string | string[] | undefined>>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

type Row = {
  number: string;
  date: Date;
  orderId: number | null;
  customerName: string | null;
  partner: string | null;
  net: number | null;
  tax: number | null;
  gross: number;
  accountingDocument: string | null;
  posted: boolean | null; // null = não se sabe (SAP indisponível)
  cancelled: boolean;
};

const SORTS = {
  numero: { label: "Fatura", value: (r: Row) => r.number },
  data: { label: "Data", value: (r: Row) => r.date.getTime() },
  cliente: { label: "Cliente", value: (r: Row) => r.customerName ?? r.partner },
  encomenda: { label: "Encomenda", value: (r: Row) => r.orderId },
  liquido: { label: "Sem IVA", value: (r: Row) => r.net },
  iva: { label: "IVA", value: (r: Row) => r.tax },
  total: { label: "Total", value: (r: Row) => r.gross },
  contabilidade: { label: "Contabilidade", value: (r: Row) => (r.cancelled ? 2 : r.posted == null ? null : r.posted ? 0 : 1) },
} satisfies Record<string, { label: string; value: (r: Row) => string | number | null }>;
type SortKey = keyof typeof SORTS;
const SORT_KEYS = Object.keys(SORTS) as SortKey[];
const DESC_FIRST: SortKey[] = ["numero", "data", "encomenda", "liquido", "iva", "total"];

const COLS = "grid grid-cols-[1fr_0.8fr_2fr_0.9fr_1fr_0.9fr_1fr_1.3fr] items-center gap-2";
const badge = "inline-flex rounded-full px-2.5 py-1 text-xs font-extrabold whitespace-nowrap";
const fmtDate = (d: Date) => d.toLocaleDateString("pt-PT", { timeZone: "UTC" }); // datas do SAP: dia, sem hora

export default function FaturasPage({ searchParams }: { searchParams: Search }) {
  return (
    <Suspense fallback={<AdminHeader kicker="A ler as faturas do SAP…" title="Faturas" />}>
      <Invoices searchParams={searchParams} />
    </Suspense>
  );
}

async function Invoices({ searchParams }: { searchParams: Search }) {
  await connection();
  const sp = await searchParams;
  const q = first(sp.q).trim().replace(/^#/, "");
  const sort = parseSort<SortKey>(sp.ordem, sp.dir, SORT_KEYS, { key: "data", dir: "desc" });

  const [sap, orders] = await Promise.all([
    listSapInvoices().catch(() => null),
    db.order.findMany({
      where: { isDemo: false },
      select: { id: true, total: true, createdAt: true, invoiceNo: true, invoiceStatus: true, sapDelivery: true, user: { select: { name: true, sapBusinessPartner: true } } },
    }),
  ]);
  const orderBy = new Map(orders.map((o) => [o.id, o]));

  const all: Row[] = sap
    ? sap.map((f: SapInvoiceSummary) => {
        const o = f.orderId != null ? orderBy.get(f.orderId) : undefined;
        return { ...f, customerName: o?.user.name ?? null, partner: f.customer };
      })
    : orders
        .filter((o) => o.invoiceNo)
        .map((o) => ({
          number: o.invoiceNo!,
          date: o.createdAt,
          orderId: o.id,
          customerName: o.user.name,
          partner: o.user.sapBusinessPartner,
          net: null,
          tax: null,
          gross: o.total,
          accountingDocument: null,
          posted: null,
          cancelled: false,
        }));

  // Totais do mês (faturas não anuladas), com o mês de Lisboa
  const month = dayKey(new Date()).slice(0, 7);
  const valid = all.filter((r) => !r.cancelled);
  const thisMonth = valid.filter((r) => r.date.toISOString().slice(0, 7) === month);
  const sum = (rows: Row[], k: "gross" | "tax") => rows.reduce((n, r) => n + (r[k] ?? 0), 0);
  const missing = orders.filter((o) => !o.invoiceNo).sort((a, b) => b.id - a.id);
  const failed = missing.filter((o) => o.invoiceStatus === "erro").length;
  const notPosted = valid.filter((r) => r.posted === false).length;

  const needle = q.toLowerCase();
  const rows = sortRows(
    q ? all.filter((r) => r.number.includes(q) || String(r.orderId ?? "") === q || (r.customerName ?? "").toLowerCase().includes(needle) || r.partner === q) : all,
    SORTS[sort.key].value,
    sort.dir,
  );

  const href = (s: Sort) => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    p.set("ordem", s.key);
    p.set("dir", s.dir);
    return `/admin/faturas?${p}`;
  };

  const kpis = [
    { label: "Faturado este mês", value: sap ? formatEur(sum(thisMonth, "gross")) : "—", note: `${thisMonth.length} faturas · com IVA`, tint: "bg-lima" },
    { label: "IVA deste mês", value: sap ? formatEur(sum(thisMonth, "tax")) : "—", note: "19% (empresa DE00)", tint: "bg-gourmand-tint" },
    { label: "Faturas emitidas", value: String(valid.length), note: notPosted ? `${notPosted} por lançar na contabilidade` : "todas lançadas", tint: notPosted ? "bg-pendente-bg text-pendente" : "bg-entregue-bg text-entregue" },
    { label: "Por emitir", value: String(missing.length), note: failed ? `${failed} com erro` : "nenhuma com erro", tint: failed ? "bg-erro-bg text-erro" : "bg-nevoa", bad: failed > 0 },
  ];

  return (
    <>
      <AdminHeader kicker="Emitidas no SAP S/4HANA pelo robô, depois de cada compra" title="Faturas">
        <Form action="/admin/faturas" role="search" className="flex h-11 items-center gap-2 rounded-full bg-white px-4 text-muted">
          <label htmlFor="procurar" className="sr-only">Procurar fatura</label>
          <SearchIcon size={18} />
          <input id="procurar" type="search" name="q" defaultValue={q} placeholder="Fatura, encomenda ou cliente" className="w-56 border-0 bg-transparent text-sm text-ink focus:outline-none" />
        </Form>
      </AdminHeader>

      {!sap && (
        <p role="alert" className="rounded-[20px] bg-erro-bg p-4 text-sm font-semibold text-erro">
          Não foi possível ler as faturas do SAP. A lista mostra as que a loja conhece, só com o total da encomenda.{" "}
          <Link href="/admin/integracao?filtro=erros" className="underline">Ver o monitor</Link>
        </p>
      )}

      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(220px,100%),1fr))] gap-4">
        {kpis.map((k) => (
          <div key={k.label} className={`flex flex-col gap-3 rounded-3xl bg-white p-5.5 ${k.bad ? "ring-2 ring-floral ring-inset" : ""}`}>
            <span className="text-sm font-bold text-muted">{k.label}</span>
            <span className={`font-display text-[36px] leading-none font-extrabold tracking-[-0.03em] ${k.bad ? "text-erro" : ""}`}>{k.value}</span>
            <span className={`self-start rounded-full px-2.5 py-1 text-xs font-extrabold ${k.tint}`}>{k.note}</span>
          </div>
        ))}
      </div>

      {missing.length > 0 && (
        <section aria-labelledby="por-emitir" className={adminCard}>
          <h2 id="por-emitir" className={adminCardTitle}>Encomendas sem fatura</h2>
          <ul className="flex flex-col gap-1">
            {missing.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center gap-3 rounded-[14px] px-3 py-2 text-sm hover:bg-[#F7F4FF]">
                <Link href={`/admin/encomendas?id=${o.id}`} className="font-extrabold hover:underline">#{o.id}</Link>
                <span className="min-w-40 flex-1 truncate">{o.user.name}</span>
                <span className="font-bold tabular-nums">{formatEur(o.total)}</span>
                {o.invoiceStatus === "erro" ? (
                  <>
                    <span className={`${badge} bg-erro-bg text-erro`}>Falhou {o.sapDelivery ? "na fatura" : "antes da fatura"}</span>
                    <form action={retrySale}>
                      <input type="hidden" name="id" value={o.id} />
                      <button type="submit" className="btn-lift h-9 cursor-pointer rounded-full bg-floral px-4 text-[13px] font-bold">Tentar novamente</button>
                    </form>
                  </>
                ) : (
                  <span className={`${badge} bg-pendente-bg text-pendente`}>O robô está a tratar</span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-label="Lista de faturas" className="overflow-x-auto rounded-3xl bg-white p-3">
        {rows.length === 0 ? (
          <p className="p-6 text-sm text-muted">{q ? `Nenhuma fatura para “${q}”.` : "Ainda não há faturas."}</p>
        ) : (
          <div role="table" className="flex min-w-[900px] flex-col gap-0.5">
            <div role="row" className={`${COLS} px-3 py-2.5 ${tableHead}`}>
              {SORT_KEYS.map((k) => (
                <span key={k} role="columnheader" aria-sort={ariaSort(sort, k)} className={["liquido", "iva", "total"].includes(k) ? "text-right" : ""}>
                  <SortLink label={SORTS[k].label} col={k} sort={sort} href={href} firstDir={DESC_FIRST.includes(k) ? "desc" : "asc"} />
                </span>
              ))}
            </div>
            {rows.map((r) => (
              <div role="row" key={r.number} className={`${COLS} rounded-[14px] px-3 py-2.5 text-sm transition-colors hover:bg-[#F7F4FF] ${r.cancelled ? "text-muted line-through" : ""}`}>
                <span role="cell">
                  {r.orderId ? (
                    <Link href={`/admin/encomendas/${r.orderId}/fatura`} className="font-mono text-[13px] font-extrabold text-link hover:underline">{r.number}</Link>
                  ) : (
                    <span className="font-mono text-[13px] font-extrabold">{r.number}</span>
                  )}
                </span>
                <span role="cell" className="text-muted">{fmtDate(r.date)}</span>
                <span role="cell" className="flex min-w-0 items-center gap-2.5">
                  {r.customerName && <Avatar name={r.customerName} size="size-8" />}
                  <span className="min-w-0">
                    <span className="block truncate">{r.customerName ?? "—"}</span>
                    {r.partner && <span className="block font-mono text-xs text-muted">BP {r.partner}</span>}
                  </span>
                </span>
                <span role="cell">{r.orderId ? <Link href={`/admin/encomendas?id=${r.orderId}`} className="font-bold hover:underline">#{r.orderId}</Link> : "—"}</span>
                <span role="cell" className="text-right tabular-nums">{r.net != null ? formatEur(r.net) : "—"}</span>
                <span role="cell" className="text-right tabular-nums">{r.tax != null ? formatEur(r.tax) : "—"}</span>
                <span role="cell" className="text-right font-bold tabular-nums">{formatEur(r.gross)}</span>
                <span role="cell">
                  {r.cancelled ? (
                    <span className={`${badge} bg-nevoa no-underline`}>Anulada</span>
                  ) : r.posted == null ? (
                    <span className="text-muted">—</span>
                  ) : r.posted ? (
                    <span className={`${badge} bg-entregue-bg text-entregue`}>Lançada · {r.accountingDocument}</span>
                  ) : (
                    <span className={`${badge} bg-pendente-bg text-pendente`}>Por lançar</span>
                  )}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
