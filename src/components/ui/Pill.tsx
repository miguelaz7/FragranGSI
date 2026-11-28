import type { ReactNode } from "react";
import type { StockStatus } from "@/lib/catalog";
import { STOCK_BADGE } from "@/lib/design";
import { SparkleIcon } from "./icons";

// Etiquetas redondas: destaques ("✦ Assistente com IA"), estados de stock e
// estados do backoffice (pendente, enviada, entregue, erro).
export type PillTone = "lima" | "ink" | "white" | "nevoa" | "violeta" | "pendente" | "enviada" | "entregue" | "erro";

const tones: Record<PillTone, string> = {
  lima: "bg-lima text-ink",
  ink: "bg-ink text-lima",
  white: "bg-white text-ink",
  nevoa: "bg-nevoa text-ink",
  violeta: "bg-violeta text-white",
  pendente: "bg-pendente-bg text-pendente",
  enviada: "bg-enviada-bg text-enviada",
  entregue: "bg-entregue-bg text-entregue",
  erro: "bg-erro-bg text-erro",
};

export function Pill({
  tone = "lima",
  sparkle = false,
  dot,
  size = "sm",
  className = "",
  children,
}: {
  tone?: PillTone;
  sparkle?: boolean; // ✦ antes do texto
  dot?: string; // classe da bolinha, ex.: "bg-em-stock"
  size?: "xs" | "sm";
  className?: string;
  children: ReactNode;
}) {
  const sizing = size === "xs" ? "px-3 py-1.5 text-xs" : "px-3.5 py-2 text-[13px]";
  return (
    <span className={`inline-flex items-center gap-1.5 self-start rounded-full font-extrabold ${sizing} ${tones[tone]} ${className}`}>
      {sparkle && <SparkleIcon size={12} />}
      {dot && <span aria-hidden className={`size-2 rounded-full ${dot}`} />}
      {children}
    </span>
  );
}

/** Em stock / Últimas unidades / Esgotado */
export function StockBadge({ status, className = "" }: { status: StockStatus; className?: string }) {
  const s = STOCK_BADGE[status];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-extrabold ${s.className} ${className}`}>
      <span aria-hidden className={`size-2 rounded-full ${s.dot}`} />
      {s.label}
    </span>
  );
}
