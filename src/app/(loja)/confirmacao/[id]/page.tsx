import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatEur, formatLongDate } from "@/lib/format";
import { PAGE, familyStyle } from "@/lib/design";
import Bottle from "@/components/Bottle";
import { ButtonLink } from "@/components/ui/Button";
import { AutoRefresh } from "@/components/AutoRefresh";
import { saleProgress } from "@/lib/sales";
import { Accent } from "@/components/ui/Title";

export const metadata: Metadata = { title: "Encomenda confirmada" };

// Página de confirmação de uma encomenda do cliente com sessão (lê só a BD). O checkout
// redireciona para aqui; os passos acompanham a venda que o robô faz no SAP e a página
// atualiza-se sozinha até a fatura estar emitida.

// Papelinhos do fundo (decorativos, posições fixas)
const CONFETTI = [
  ["6%", "14%", "bg-lima", "rotate-12", "w-4 h-8"], ["18%", "70%", "bg-floral", "-rotate-12", "size-5 rounded-full"],
  ["32%", "8%", "bg-white/40", "rotate-45", "w-3 h-6"], ["48%", "82%", "bg-lima", "rotate-6", "size-4 rounded-full"],
  ["62%", "12%", "bg-oriental", "-rotate-45", "w-4 h-9"], ["74%", "60%", "bg-white/40", "rotate-12", "size-6 rounded-full"],
  ["86%", "20%", "bg-floral", "rotate-30", "w-3 h-7"], ["92%", "76%", "bg-lima", "-rotate-12", "w-5 h-5"],
] as const;

const CheckIcon = ({ size = 20 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
);

// Tipo escrito à mão: os tipos PageProps só são gerados para rotas novas no próximo build
type Params = Promise<{ id: string }>;

export default function ConfirmacaoPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<p className={`${PAGE} py-10 text-muted`}>A carregar encomenda…</p>}>
      <Confirmation params={params} />
    </Suspense>
  );
}

async function Confirmation({ params }: { params: Params }) {
  const id = Number((await params).id);
  const user = await getCurrentUser();
  if (!user || !Number.isInteger(id)) notFound();

  // Só as encomendas do próprio cliente
  const order = await db.order.findFirst({ where: { id, userId: user.id }, include: { items: true } });
  if (!order) notFound();
  const infos = await db.productInfo.findMany({ where: { sapProduct: { in: order.items.map((i) => i.sapProduct) } } });
  const familyOf = new Map(infos.map((i) => [i.sapProduct, i]));

  // Passos a partir dos estados reais da venda no SAP (lib/sales.ts) e da entrega
  const progresso = saleProgress(order);
  const invoiced = !!order.invoiceNo;
  const delivered = order.status === "Entregue";
  const done = [true, !!order.sapSalesOrder, !!order.sapDelivery, invoiced, delivered];
  const current = done.indexOf(false);
  const aTratar = progresso === "erro" ? "Atraso no registo: estamos a tratar" : null;
  const steps = [
    { label: "Confirmada", sub: formatLongDate(order.createdAt) },
    { label: "Registada", sub: order.sapSalesOrder ? `Encomenda SAP ${order.sapSalesOrder}` : (aTratar ?? "A registar no SAP") },
    { label: "Enviada", sub: order.sapDelivery ? `Saiu do armazém · ${order.sapDelivery}` : !order.sapSalesOrder ? "A seguir" : (aTratar ?? "A preparar") },
    { label: "Faturada", sub: invoiced ? `Fatura ${order.invoiceNo}` : !order.sapDelivery ? "A seguir" : (aTratar ?? "A emitir") },
    { label: "Entregue", sub: delivered ? "Na tua morada" : "2 a 4 dias úteis" },
  ];
  const firstName = user.name.split(/\s+/)[0];

  return (
    <>
      {!invoiced && progresso !== "erro" && <AutoRefresh seconds={20} />}
      <section className="px-[clamp(16px,3vw,40px)] pt-2">
        <div className="relative mx-auto flex max-w-[1320px] flex-col items-start gap-6 overflow-hidden rounded-section bg-violeta p-[clamp(32px,6vw,80px)] text-white">
          {CONFETTI.map(([l, t, bg, rot, size], i) => (
            <span key={i} aria-hidden className={`absolute rounded-sm ${bg} ${rot} ${size}`} style={{ left: l, top: t }} />
          ))}
          <span aria-hidden className="relative flex size-22 items-center justify-center rounded-full bg-lima text-ink"><CheckIcon size={40} /></span>
          <h1 className="title relative text-[clamp(56px,8vw,120px)] leading-[0.88] tracking-[-0.05em]">Está feito, <Accent>{firstName}!</Accent></h1>
          <p className="relative max-w-[580px] text-[19px] leading-normal text-violeta-claro">
            A tua encomenda foi confirmada.{" "}
            {invoiced ? "A fatura já está disponível." : "Estamos a registá-la no SAP: os passos abaixo vão aparecendo (demora uns minutos)."}
          </p>
          <div className="relative flex flex-wrap gap-3">
            {invoiced ? (
              <ButtonLink href={`/conta/encomendas/${order.id}/fatura`} size="lg">Ver fatura</ButtonLink>
            ) : (
              <button type="button" disabled className="h-14 rounded-full bg-lima px-6.5 text-base font-bold text-ink disabled:opacity-60">
                Fatura a ser emitida…
              </button>
            )}
            <ButtonLink href="/conta" variant="outline" size="lg">Ver as minhas encomendas</ButtonLink>
          </div>
        </div>
      </section>

      <div className={`${PAGE} flex flex-col gap-5 pt-6`}>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(240px,100%),1fr))] gap-4">
          <div className="flex flex-col gap-1.5 rounded-card bg-nevoa p-6">
            <span className="text-xs font-extrabold tracking-widest text-muted uppercase">Encomenda</span>
            <span className="font-display text-[28px] font-extrabold">#{order.id}</span>
          </div>
          <div className="flex flex-col gap-1.5 rounded-card bg-nevoa p-6">
            <span className="text-xs font-extrabold tracking-widest text-muted uppercase">Fatura</span>
            <span className="font-display text-[28px] font-extrabold">{order.invoiceNo ?? "Por emitir"}</span>
          </div>
          <div className="flex flex-col gap-1.5 rounded-card bg-lima p-6">
            <span className="text-xs font-extrabold tracking-widest uppercase">Total</span>
            <span className="font-display text-[28px] font-extrabold">{formatEur(order.total)}</span>
          </div>
        </div>

        <section aria-labelledby="track-title" className="flex flex-col gap-6 rounded-[32px] border-2 border-linha-2 p-7">
          <h2 id="track-title" className="font-display text-[28px] font-extrabold tracking-[-0.02em]">Onde está a tua encomenda</h2>
          <ol className="grid grid-cols-[repeat(auto-fit,minmax(min(150px,100%),1fr))] gap-y-4">
            {steps.map((s, i) => (
              <li key={s.label} aria-current={i === current ? "step" : undefined} className="flex flex-col gap-3">
                <div className="flex items-center">
                  {done[i] ? (
                    <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-full bg-violeta text-white"><CheckIcon /></span>
                  ) : i === current ? (
                    <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-full border-3 border-violeta bg-white">
                      <span className="size-3.5 animate-pulse rounded-full bg-violeta" />
                    </span>
                  ) : (
                    <span aria-hidden className="size-10 shrink-0 rounded-full border-3 border-linha bg-white" />
                  )}
                  {i < steps.length - 1 && <span aria-hidden className={`mx-2 h-1 flex-auto rounded-full ${done[i + 1] ? "bg-violeta" : "bg-linha"}`} />}
                </div>
                <div className="flex flex-col gap-0.5 pr-3">
                  <span className={`text-base font-extrabold ${done[i] || i === current ? "" : "text-muted"}`}>
                    {s.label}<span className="sr-only">{done[i] ? " (concluído)" : i === current ? " (em curso)" : ""}</span>
                  </span>
                  <span className="text-[13px] text-muted">{s.sub}</span>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <div className="flex flex-wrap items-stretch gap-5">
          <section aria-labelledby="items-title" className="flex min-w-0 flex-[3_1_480px] flex-col gap-4 rounded-[32px] border-2 border-linha-2 p-7">
            <h2 id="items-title" className="font-display text-2xl font-extrabold tracking-[-0.02em]">O que vem a caminho</h2>
            {order.items.map((item) => {
              const info = familyOf.get(item.sapProduct);
              return (
                <div key={item.id} className="flex items-center gap-4">
                  <span className={`flex h-21.5 w-18 shrink-0 items-end justify-center rounded-[18px] ${familyStyle(info?.family).tintClass}`}>
                    <Bottle code={item.sapProduct} info={info} width={50} className="mb-1" />
                  </span>
                  <span className="flex flex-auto flex-col gap-0.5">
                    <span className="text-[17px] font-extrabold">{item.name}</span>
                    <span className="text-sm text-muted">{info && `${info.sizeMl} ml · `}{item.quantity} × {formatEur(item.unitPrice)}</span>
                  </span>
                  <span className="text-[17px] font-extrabold">{formatEur(item.quantity * item.unitPrice)}</span>
                </div>
              );
            })}
          </section>
          <section aria-labelledby="ship-title" className="flex min-w-0 flex-[2_1_320px] flex-col gap-4.5 rounded-[32px] bg-nevoa p-7">
            <h2 id="ship-title" className="font-display text-2xl font-extrabold tracking-[-0.02em]">Entrega e pagamento</h2>
            <div className="flex flex-col gap-1">
              <span className="text-xs font-extrabold tracking-widest text-muted uppercase">Morada</span>
              <span className="text-base leading-normal">
                {user.name}
                {user.address && <><br />{user.address}</>}
                {(user.postalCode || user.city) && <><br />{[user.postalCode, user.city].filter(Boolean).join(" ")}</>}
              </span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-xs font-extrabold tracking-widest text-muted uppercase">Fatura</span>
              <span className="text-base">{invoiced ? `Emitida no SAP · ${order.invoiceNo}` : "Por emitir"}</span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-xs font-extrabold tracking-widest text-muted uppercase">Envio</span>
              <span className="text-base">Envio standard · {order.status}</span>
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
