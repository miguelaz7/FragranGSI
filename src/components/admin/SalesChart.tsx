"use client";

import { useState } from "react";
import { formatEur } from "@/lib/format";

type Day = { label: string; value: number; count: number };

// Gráfico de barras das vendas diárias. Cada barra é um botão: ao escolher um dia,
// o detalhe (valor e n.º de encomendas) aparece por cima. Começa em "Hoje".
export function SalesChart({ days }: { days: Day[] }) {
  const today = days.length - 1;
  const [active, setActive] = useState(today);
  const max = Math.max(...days.map((d) => d.value));
  const d = days[active];
  const orders = (n: number) => `${n} ${n === 1 ? "encomenda" : "encomendas"}`;

  return (
    <>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="vendas7" className="font-display text-xl font-extrabold">Vendas dos últimos 7 dias</h2>
        <span aria-live="polite" className="text-sm font-bold text-link">
          {active === today ? "Hoje" : `Dia ${d.label}`} · {formatEur(d.value)} · {orders(d.count)}
        </span>
      </div>
      {max === 0 ? (
        <p className="flex h-[230px] items-center justify-center text-sm text-muted">Sem vendas nos últimos 7 dias.</p>
      ) : (
        <div>
          <div role="group" aria-label="Vendas por dia, escolhe um dia para ver o detalhe" className="flex h-[230px] items-end gap-3 border-b-2 border-[#EEE9F6]">
            {days.map((day, i) => (
              <button
                key={day.label}
                type="button"
                aria-pressed={i === active}
                aria-label={`${day.label === "Hoje" ? "Hoje" : day.label}: ${formatEur(day.value)}, ${orders(day.count)}`}
                onClick={() => setActive(i)}
                className="flex h-full flex-1 cursor-pointer flex-col items-center justify-end gap-2"
              >
                <span className="text-xs font-bold whitespace-nowrap text-muted">{formatEur(Math.round(day.value))}</span>
                <span
                  className={`w-full max-w-12 rounded-t-[10px] transition-colors ${i === active ? "bg-violeta" : "bg-[#8F72FF] hover:bg-violeta/80"}`}
                  style={{ height: `${Math.max((day.value / max) * 180, day.value > 0 ? 3 : 0)}px` }}
                />
              </button>
            ))}
          </div>
          <div aria-hidden className="mt-2 flex gap-3">
            {days.map((day) => (
              <span key={day.label} className="flex-1 text-center text-xs font-semibold text-muted">{day.label}</span>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
