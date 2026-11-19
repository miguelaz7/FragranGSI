import type { Metadata } from "next";
import Link from "next/link";
import Form from "next/form";
import { Suspense } from "react";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { formatDayMonth, formatEur } from "@/lib/format";
import type { Prisma } from "@/generated/prisma/client";
import { AdminHeader, Avatar, InvoicePill, StatusPill, tableHead } from "@/components/admin/ui";
import { SearchIcon } from "@/components/ui/icons";

export const metadata: Metadata = { title: "Encomendas" };

// Lista e detalhe das encomendas (só leitura da BD). Filtros e encomenda escolhida no URL:
// ?estado=Pendente  ?q=1048|nome|NIF  ?id=1048

const TABS = [
  { value: null, label: "Todas" },
  { value: "Pendente", label: "Pendentes" },
  { value: "Enviada", label: "Enviadas" },
  { value: "Entregue", label: "Entregues" },
] as const;

const COLS = "grid grid-cols-[0.6fr_0.9fr_2.3fr_0.8fr_0.9fr_1fr_1.2fr] items-center gap-2";
const time = (d: Date) => d.toLocaleTimeString("pt-PT", { timeZone: "Europe/Lisbon", hour: "2-digit", minute: "2-digit" });

type Search = Record<string, string | string[] | undefined>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default function EncomendasPage({ searchParams }: { searchParams: Promise<Search> }) {
  return (
    <Suspense fallback={<AdminHeader kicker="A carregar…" title="Encomendas" />}>
      <Orders searchParams={searchParams} />
    </Suspense>
  );
}

async function Orders({ searchParams }: { searchParams: Promise<Search> }) {
  await connection();
  const sp = await searchParams;
  const estado = first(sp.estado) || null;
  const q = first(sp.q).trim().replace(/^#/, "");
  const selectedId = Number(first(sp.id)) || null;

  // Pesquisa: n.º da encomenda, nome do cliente ou NIF
  const search: Prisma.OrderWhereInput = q
    ? {
        OR: [
          ...(Number.isInteger(Number(q)) ? [{ id: Number(q) }] : []),
          { user: { name: { contains: q, mode: "insensitive" } } },
          { user: { nif: { contains: q } } },
        ],
      }
    : {};

  const userSelect = { name: true, nif: true, sapBusinessPartner: true, sapDraftUuid: true, moloniCustomerId: true } as const;
  const [orders, counts] = await Promise.all([
    db.order.findMany({
      where: { ...search, ...(estado ? { status: estado } : {}) },
      include: { items: true, user: { select: userSelect } },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    db.order.groupBy({ by: ["status"], where: search, _count: { _all: true } }),
  ]);
  const countBy = new Map(counts.map((c) => [c.status, c._count._all]));
  const total = counts.reduce((n, c) => n + c._count._all, 0);
  const selected =
    (selectedId && orders.find((o) => o.id === selectedId)) ||
    (selectedId && (await db.order.findUnique({ where: { id: selectedId }, include: { items: true, user: { select: userSelect } } }))) ||
    orders[0] ||
    null;

  const href = (p: { estado?: string | null; id?: number }) => {
    const s = new URLSearchParams();
    const e = p.estado === undefined ? estado : p.estado;
    if (e) s.set("estado", e);
    if (q) s.set("q", q);
    if (p.id) s.set("id", String(p.id));
    const str = s.toString();
    return `/admin/encomendas${str ? `?${str}` : ""}`;
  };

  return (
    <>
      <AdminHeader kicker="Loja online · últimas 100" title="Encomendas">
        <Form action="/admin/encomendas" role="search" className="flex h-11 items-center gap-2 rounded-full bg-white px-4 text-muted">
          <label htmlFor="procurar" className="sr-only">Procurar encomenda</label>
          <SearchIcon size={18} />
          {estado && <input type="hidden" name="estado" value={estado} />}
          <input id="procurar" type="search" name="q" defaultValue={q} placeholder="N.º, cliente ou NIF" className="w-50 border-0 bg-transparent text-sm text-ink focus:outline-none" />
        </Form>
        {/* TODO: exportar CSV ainda não existe (há a API JSON em /api/admin/encomendas) */}
      </AdminHeader>

      <nav aria-label="Filtrar por estado" className="flex flex-wrap gap-2">
        {TABS.map((t) => {
          const on = t.value === estado;
          const n = t.value ? countBy.get(t.value) ?? 0 : total;
          return (
            <Link
              key={t.label}
              href={href({ estado: t.value })}
              aria-current={on ? "page" : undefined}
              className={`btn-lift inline-flex h-11 items-center rounded-full px-4.5 text-sm font-bold ${on ? "bg-ink text-white" : "bg-white"}`}
            >
              {t.label} · {n}
            </Link>
          );
        })}
      </nav>

      <div className="flex flex-wrap items-start gap-4">
        <section aria-label="Lista de encomendas" className="min-w-0 flex-[999_1_560px] overflow-x-auto rounded-3xl bg-white p-3">
          {orders.length === 0 ? (
            <p className="p-6 text-sm text-muted">{q ? `Nenhuma encomenda para “${q}”.` : "Ainda não há encomendas."}</p>
          ) : (
            <div className="flex min-w-[760px] flex-col gap-0.5">
              <div className={`${COLS} px-3 py-2.5 ${tableHead}`}>
                <span>N.º</span><span>Data</span><span>Cliente</span><span>BP (SAP)</span><span>Total</span><span>Estado</span><span>Fatura (Moloni)</span>
              </div>
              {orders.map((o) => {
                const on = o.id === selected?.id;
                return (
                  <Link
                    key={o.id}
                    href={href({ id: o.id })}
                    scroll={false}
                    aria-current={on ? "true" : undefined}
                    className={`${COLS} rounded-[14px] px-3 py-2.5 text-sm transition-colors ${on ? "bg-[#F1ECFF] ring-2 ring-violeta ring-inset" : "hover:bg-[#F7F4FF]"}`}
                  >
                    <span className="font-extrabold">#{o.id}</span>
                    <span className="text-muted">{formatDayMonth(o.createdAt)} {time(o.createdAt)}</span>
                    <span className="flex min-w-0 items-center gap-2.5">
                      <Avatar name={o.user.name} size="size-8" />
                      <span className="truncate">{o.user.name}</span>
                      {o.isDemo && <span className="rounded-full bg-citrico-tint px-2 py-0.5 text-[11px] font-extrabold">Demo</span>}
                    </span>
                    <span className="font-mono text-[13px]">{o.user.sapBusinessPartner ?? "—"}</span>
                    <span className="font-bold">{formatEur(o.total)}</span>
                    <span><StatusPill status={o.status} /></span>
                    <span><InvoicePill status={o.invoiceStatus} number={o.moloniDocumentNo} /></span>
                  </Link>
                );
              })}
            </div>
          )}
        </section>

        {selected && <OrderDetail order={selected} />}
      </div>
    </>
  );
}

type OrderWithUser = Prisma.OrderGetPayload<{
  include: { items: true; user: { select: { name: true; nif: true; sapBusinessPartner: true; sapDraftUuid: true; moloniCustomerId: true } } };
}>;

function OrderDetail({ order }: { order: OrderWithUser }) {
  const u = order.user;
  // Percurso da integração, a partir do que está guardado na BD
  const ok = "bg-em-stock text-white";
  const bad = "bg-floral text-ink";
  const wait = "bg-nevoa text-muted";
  const steps = [
    u.sapBusinessPartner
      ? { tone: ok, icon: "✓", text: `Cliente ${u.sapBusinessPartner} no SAP` }
      : u.sapDraftUuid
        ? { tone: bad, icon: "!", text: "Cliente em rascunho no SAP (falta a ativação)" }
        : { tone: bad, icon: "!", text: "Cliente sem parceiro no SAP" },
    u.moloniCustomerId
      ? { tone: ok, icon: "✓", text: `Cliente ${u.moloniCustomerId} no Moloni` }
      : { tone: bad, icon: "!", text: "Cliente por criar no Moloni" },
    order.invoiceStatus === "emitida"
      ? { tone: ok, icon: "✓", text: `Fatura-recibo ${order.moloniDocumentNo ?? ""} emitida no Moloni` }
      : order.invoiceStatus === "erro"
        ? { tone: bad, icon: "!", text: "A fatura-recibo falhou no Moloni" }
        : { tone: wait, icon: "…", text: "Fatura-recibo por emitir" },
  ];
  const failed = steps.some((s) => s.tone === bad);

  return (
    <aside aria-label="Detalhe da encomenda" className="sticky top-4 flex min-w-0 flex-[1_1_320px] flex-col gap-4.5 rounded-3xl bg-white p-6">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-display text-[26px] font-extrabold tracking-[-0.02em]">Encomenda #{order.id}</h2>
        <span className="text-[13px] text-muted">{formatDayMonth(order.createdAt)} {time(order.createdAt)}</span>
      </div>
      <div className="flex items-center gap-3 rounded-[18px] bg-nevoa p-3.5">
        <Avatar name={u.name} size="size-11" />
        <div className="flex flex-col gap-0.5 text-[13px] text-muted">
          <span className="text-base font-extrabold text-ink">{u.name}</span>
          <span>BP SAP {u.sapBusinessPartner ?? "—"} · Cliente Moloni {u.moloniCustomerId ?? "por criar"}</span>
          {u.nif && <span>NIF {u.nif}</span>}
        </div>
      </div>
      <div className="flex flex-col text-sm">
        {order.items.map((i) => (
          <div key={i.id} className="flex justify-between gap-3 border-b-2 border-nevoa py-2.5">
            <span>{i.name} × {i.quantity}</span>
            <span className="font-bold">{formatEur(i.unitPrice * i.quantity)}</span>
          </div>
        ))}
        <div className="flex justify-between pt-3 text-base font-extrabold"><span>Total</span><span>{formatEur(order.total)}</span></div>
      </div>
      <div className="flex flex-col gap-2.5">
        <span className={tableHead}>Percurso da integração</span>
        {steps.map((s) => (
          <div key={s.text} className="flex items-start gap-2.5 text-sm">
            <span aria-hidden className={`flex size-5.5 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${s.tone}`}>{s.icon}</span>
            <span className="leading-snug">{s.text}</span>
          </div>
        ))}
      </div>
      {/* TODO: mudar o estado (Pendente → Enviada → Entregue) ainda não tem Server Action */}
      <label className="flex flex-col gap-2 text-[13px] font-bold text-muted">
        Estado da encomenda
        <select disabled defaultValue={order.status} className="h-11.5 rounded-[14px] border-2 border-linha bg-white px-3.5 text-sm font-semibold text-ink disabled:opacity-70">
          {["Pendente", "Enviada", "Entregue"].map((s) => <option key={s}>{s}</option>)}
        </select>
        <span className="font-normal">Alterar o estado ainda não está disponível.</span>
      </label>
      {failed ? (
        <Link href="/admin/integracao?filtro=erros" className="btn-lift flex h-12.5 items-center justify-center rounded-full bg-floral text-[15px] font-extrabold text-ink">
          Ver erro e tentar novamente
        </Link>
      ) : (
        order.invoiceStatus === "emitida" && (
          // TODO: o PDF da fatura (Moloni) ainda não tem rota na app
          <button type="button" disabled className="flex h-12.5 items-center justify-center rounded-full bg-ink text-[15px] font-bold text-white opacity-60">
            Abrir fatura (PDF)
          </button>
        )
      )}
    </aside>
  );
}
