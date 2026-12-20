"use client";

import { useActionState, useState } from "react";
import { analyze, applySuggestion, ignoreSuggestion, type AnalyzeState, type ApplyState } from "@/app/admin/analista/actions";
import type { PerfumeMetrics, SuggestionKind } from "@/lib/advisor";
import { formatEur } from "@/lib/format";

// Partes interativas dos cartões de decisão: o botão «Analisar a loja» e o formulário de
// cada sugestão (a pessoa pode ajustar a % / a data / a quantidade antes de aplicar).

export function AnalyzeButton({ hasSuggestions }: { hasSuggestions: boolean }) {
  const [state, action, pending] = useActionState<AnalyzeState>(analyze, null);
  return (
    <div className="flex flex-col gap-3">
      <form action={action}>
        <button
          type="submit"
          disabled={pending}
          className="btn-lift flex h-12 cursor-pointer items-center gap-2.5 rounded-full bg-lima px-6 text-[15px] font-extrabold text-ink disabled:cursor-wait disabled:opacity-70"
        >
          <Sparkle spinning={pending} />
          {pending ? "A analisar vendas, stock e promoções…" : hasSuggestions ? "Analisar outra vez" : "Analisar a loja"}
        </button>
      </form>
      {state && (
        <div role={state.ok ? "status" : "alert"} className={`flex flex-col gap-1.5 text-sm ${state.ok ? "text-white/85" : "text-[#FFB4B4]"}`}>
          {state.summary && <p className="max-w-[760px] text-[15px] leading-relaxed text-white">{state.summary}</p>}
          <p className="text-white/60">{state.message}</p>
          {state.discarded && state.discarded.length > 0 && (
            <details className="text-xs text-white/50">
              <summary className="cursor-pointer">{state.discarded.length} sugestões da IA recusadas pela validação</summary>
              <ul className="mt-1 list-disc pl-5">{state.discarded.map((d) => <li key={d}>{d}</li>)}</ul>
            </details>
          )}
        </div>
      )}
    </div>
  );
}

function Sparkle({ spinning }: { spinning: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden className={spinning ? "animate-spin" : ""}>
      <path d="M12 2l2.2 6.3L20.5 10.5l-6.3 2.2L12 19l-2.2-6.3L3.5 10.5l6.3-2.2z" />
    </svg>
  );
}

const field = "h-10 rounded-xl border-2 border-linha bg-white px-3 text-sm focus:border-violeta focus:outline-none";

export function SuggestionForm({ id, kind, params, metrics, today }: {
  id: string;
  kind: SuggestionKind;
  params: { pct?: number; until?: string; quantity?: number };
  metrics: PerfumeMetrics;
  today: string;
}) {
  const [state, action, pending] = useActionState<ApplyState, FormData>(applySuggestion, null);
  const [pct, setPct] = useState(params.pct ?? 10);
  const [quantity, setQuantity] = useState(params.quantity ?? 30);
  const base = metrics.precoSemDesconto;

  return (
    <div className="flex flex-col gap-2">
      <form action={action} className="flex flex-wrap items-end gap-2.5">
        <input type="hidden" name="id" value={id} />
        {kind === "promocao" && (
          <>
            <label className="flex flex-col gap-1 text-xs font-semibold">
              Desconto (%)
              <input name="pct" type="number" min={5} max={50} value={pct} onChange={(e) => setPct(Number(e.target.value))} className={`${field} w-20`} />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold">
              Até
              <input name="until" type="date" min={today} defaultValue={params.until} className={`${field} w-38`} />
            </label>
            {base !== null && pct > 0 && (
              <span className="pb-2 text-sm">
                <span className="text-muted line-through">{formatEur(base)}</span>{" "}
                <strong>{formatEur(Math.round(base * (100 - pct)) / 100)}</strong>
              </span>
            )}
          </>
        )}
        {kind === "stock" && (
          <label className="flex flex-col gap-1 text-xs font-semibold">
            Unidades
            <input name="quantity" type="number" min={1} max={500} value={quantity} onChange={(e) => setQuantity(Number(e.target.value))} className={`${field} w-24`} />
            <span className="font-normal text-muted">
              fica com {metrics.stockSap + (quantity || 0)} un.
              {metrics.ritmoDiario > 0 && ` (~${Math.floor((metrics.stockSap + (quantity || 0)) / metrics.ritmoDiario)} dias)`}
            </span>
          </label>
        )}
        <div className="ml-auto flex gap-2">
          <button
            type="submit"
            disabled={pending}
            className="btn-lift h-10 cursor-pointer rounded-full bg-violeta px-5 text-sm font-bold text-white disabled:opacity-60"
          >
            {pending ? "A aplicar…" : "Aplicar"}
          </button>
          <button
            type="submit"
            formAction={ignoreSuggestion}
            disabled={pending}
            className="btn-lift h-10 cursor-pointer rounded-full border-2 border-linha px-4 text-sm font-bold text-muted disabled:opacity-60"
          >
            Ignorar
          </button>
        </div>
      </form>
      {state && <p role={state.ok ? "status" : "alert"} className={`text-xs ${state.ok ? "text-em-stock" : "text-erro"}`}>{state.message}</p>}
    </div>
  );
}
