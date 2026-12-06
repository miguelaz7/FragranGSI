import type { ReactNode } from "react";
import Link from "next/link";
import type { Sort, SortDir } from "@/lib/sort";

// Peças de apresentação partilhadas pelo backoffice (visual "pop", DESIGN.md).

// Linha da barra lateral (usada pelo AdminSidebar, servidor, e pelo AdminSidebarLink, cliente).
// Tem de viver num módulo sem "use client": exportada de um, chegava ao servidor como referência e não como texto.
export const sidebarItem = "flex h-11.5 items-center gap-3 rounded-[14px] px-3.5 text-[15px]";

export const adminCard = "flex flex-col gap-4 rounded-3xl bg-white p-6";
export const adminCardTitle = "font-display text-xl font-extrabold tracking-[-0.01em]";
export const tableHead = "text-xs font-bold tracking-[0.06em] text-muted uppercase";

/** Título de página: linha pequena por cima + título grande. */
export function AdminHeader({ kicker, title, children }: { kicker: ReactNode; title: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="flex flex-col gap-1">
        <span className="text-sm font-semibold text-muted">{kicker}</span>
        <h1 className="font-display text-[40px] leading-tight font-extrabold tracking-[-0.04em]">{title}</h1>
      </div>
      {children && <div className="flex flex-wrap items-center gap-2.5">{children}</div>}
    </div>
  );
}

// Estados de envio da encomenda e do registo de integração
const ORDER_TONE: Record<string, string> = {
  Pendente: "bg-pendente-bg text-pendente",
  Enviada: "bg-enviada-bg text-enviada",
  Entregue: "bg-entregue-bg text-entregue",
};
const LOG_TONE: Record<string, string> = {
  OK: "bg-entregue-bg text-entregue",
  Erro: "bg-erro-bg text-erro",
  Resolvido: "bg-gourmand-tint text-[#3B1FA8]",
};

export function StatusPill({ status, kind = "order" }: { status: string; kind?: "order" | "log" }) {
  const tone = (kind === "order" ? ORDER_TONE : LOG_TONE)[status] ?? "bg-nevoa text-ink";
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-extrabold whitespace-nowrap ${tone}`}>{status}</span>;
}

/** Fatura da encomenda: n.º do documento, "Falhou" ou "Por emitir". */
export function InvoicePill({ status, number }: { status: string; number: string | null }) {
  if (status === "erro") return <span className="inline-flex rounded-full bg-erro-bg px-2.5 py-1 text-xs font-extrabold text-erro">Falhou</span>;
  return (
    <span className="inline-flex rounded-full bg-nevoa px-2.5 py-1 text-xs font-extrabold whitespace-nowrap">
      {number ?? (status === "emitida" ? "Emitida" : "Por emitir")}
    </span>
  );
}

const AVATAR_COLORS = ["bg-floral-tint", "bg-aquatico-tint", "bg-citrico-tint", "bg-verde-tint", "bg-gourmand-tint", "bg-oriental-tint"];

/** Círculo com as iniciais do cliente (a cor depende do nome, para ser sempre a mesma). */
export function Avatar({ name, size = "size-8.5" }: { name: string; size?: string }) {
  const parts = name.trim().split(/\s+/);
  const initials = ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return (
    <span aria-hidden className={`flex shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${size} ${AVATAR_COLORS[h % AVATAR_COLORS.length]}`}>
      {initials}
    </span>
  );
}

/** Valor de aria-sort para o cabeçalho de uma coluna. */
export const ariaSort = (sort: Sort, col: string) =>
  sort.key === col ? (sort.dir === "asc" ? "ascending" : "descending") : undefined;

/**
 * Cabeçalho de coluna que ordena a tabela: o primeiro clique usa `firstDir`, o seguinte inverte.
 * `href` constrói o URL da página com a nova ordem (cada página sabe que filtros tem de manter).
 */
export function SortLink({ label, col, sort, href, firstDir = "asc" }: {
  label: string;
  col: string;
  sort: Sort;
  href: (s: Sort) => string;
  firstDir?: SortDir;
}) {
  const on = sort.key === col;
  const next: SortDir = on ? (sort.dir === "asc" ? "desc" : "asc") : firstDir;
  return (
    <Link
      href={href({ key: col, dir: next })}
      scroll={false}
      title={`Ordenar por ${label} (${next === "asc" ? "crescente" : "decrescente"})`}
      className={`inline-flex items-center gap-1 whitespace-nowrap uppercase hover:text-ink ${on ? "text-ink" : ""}`}
    >
      {label}
      <span aria-hidden className={on ? "" : "opacity-30"}>{on ? (sort.dir === "asc" ? "▲" : "▼") : "↕"}</span>
    </Link>
  );
}
