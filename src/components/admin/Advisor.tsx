import { connection } from "next/server";
import Link from "next/link";
import { db } from "@/lib/db";
import { KIND_LABEL, measureEffect, type PerfumeMetrics, type SuggestionKind } from "@/lib/advisor";
import { sapToday } from "@/lib/integration/sap";
import { geminiConfigured } from "@/lib/integration/gemini";
import { timeAgo } from "@/lib/format";
import { AutoRefresh } from "@/components/AutoRefresh";
import { Accent } from "@/components/ui/Title";
import { AnalyzeButton, SuggestionForm } from "./AdvisorClient";

// Cartões de decisão do Analista IA: a IA propõe (lib/advisor.ts), uma pessoa aplica,
// o robô grava no SAP. Em baixo, as decisões já aplicadas e o efeito nas vendas.

const KIND_STYLE: Record<SuggestionKind, string> = {
  promocao: "bg-lima text-ink",
  terminar_promocao: "bg-nevoa text-ink",
  stock: "bg-violeta text-white",
  destacar: "bg-ink text-lima",
  tirar_destaque: "bg-nevoa text-muted",
};

function Trend({ m }: { m: PerfumeMetrics }) {
  const up = m.variacaoPct !== null && m.variacaoPct > 0;
  const down = m.variacaoPct !== null && m.variacaoPct < 0;
  return (
    <span className={up ? "text-em-stock" : down ? "text-erro" : "text-muted"}>
      {up ? "▲" : down ? "▼" : "•"} {m.unidades7dAnteriores} → {m.unidades7d} un./semana
    </span>
  );
}

function Chips({ m }: { m: PerfumeMetrics }) {
  const chip = "rounded-full bg-nevoa px-2.5 py-1";
  return (
    <div className="flex flex-wrap gap-1.5 text-xs font-semibold">
      <span className={chip}><Trend m={m} /></span>
      <span className={chip}>Stock SAP {m.stockSap} un.</span>
      <span className={`${chip} ${m.diasDeStock !== null && m.diasDeStock < 10 ? "text-erro" : ""}`}>
        {m.diasDeStock === null ? "sem vendas recentes" : `${m.diasDeStock} dias de stock`}
      </span>
      {m.promocao && <span className={chip}>em promoção −{m.promocao.pct}%</span>}
      {m.destaque && <span className={chip}>★ em destaque</span>}
      {m.emCarrinhos > 0 && <span className={chip}>{m.emCarrinhos} em carrinhos</span>}
    </div>
  );
}

export async function Advisor() {
  await connection();
  const now = new Date();
  const [open, done] = await Promise.all([
    db.aiSuggestion.findMany({ where: { status: { in: ["pendente", "a aplicar"] } }, orderBy: { createdAt: "asc" } }),
    db.aiSuggestion.findMany({ where: { status: { in: ["aplicada", "erro"] } }, orderBy: { createdAt: "desc" }, take: 8 }),
  ]);
  const effects = await Promise.all(done.map((s) => (s.status === "aplicada" && s.appliedAt ? measureEffect(s.sapProduct, s.appliedAt, now) : null)));
  const today = sapToday().toISOString().slice(0, 10);
  const working = open.some((s) => s.status === "a aplicar");

  return (
    <section className="flex flex-col gap-5 rounded-[28px] bg-ink p-[clamp(20px,3vw,32px)] text-white">
      {working && <AutoRefresh seconds={8} />}
      <div className="flex flex-wrap items-start justify-between gap-6">
        <div className="flex max-w-[620px] flex-col gap-1.5">
          <span className="text-xs font-extrabold tracking-[0.12em] text-lima uppercase">Gestor de loja com IA</span>
          <h2 className="font-display text-[clamp(26px,3vw,36px)] leading-[1.05] font-extrabold tracking-[-0.03em]">
            A IA sugere, <Accent className="text-lima">tu decides</Accent>, o robô faz no SAP.
          </h2>
          <p className="text-sm text-white/65">
            O servidor calcula as vendas, o ritmo e os dias de stock de cada perfume; o Gemini propõe promoções, entradas de
            stock e destaques; cada sugestão é validada antes de aparecer. Nada muda no SAP sem carregares em «Aplicar».
          </p>
        </div>
        {geminiConfigured() ? (
          <AnalyzeButton hasSuggestions={open.length > 0} />
        ) : (
          <p className="text-sm text-[#FFB4B4]">Falta a GEMINI_API_KEY no .env.</p>
        )}
      </div>

      {open.length > 0 && (
        <div className="grid gap-3.5 md:grid-cols-2 xl:grid-cols-3">
          {open.map((s) => {
            const m = s.metrics as unknown as PerfumeMetrics;
            const kind = s.kind as SuggestionKind;
            return (
              <article key={s.id} className="flex flex-col gap-3 rounded-3xl bg-white p-5 text-ink">
                <div className="flex items-center justify-between gap-2">
                  <span className={`rounded-full px-3 py-1 text-[11px] font-extrabold tracking-[0.06em] uppercase ${KIND_STYLE[kind]}`}>{KIND_LABEL[kind]}</span>
                  <Link href={`/admin/produtos/${s.sapProduct}`} className="text-xs text-muted hover:text-violeta">{s.sapProduct}</Link>
                </div>
                <h3 className="font-display text-lg leading-snug font-extrabold">{s.title}</h3>
                <p className="text-[13.5px] leading-relaxed text-muted">{s.reason}</p>
                <Chips m={m} />
                {s.status === "a aplicar" ? (
                  <p role="status" className="flex items-center gap-2 rounded-2xl bg-violeta/10 px-3.5 py-2.5 text-sm font-semibold text-violeta">
                    <span className="size-2 animate-pulse rounded-full bg-violeta" /> {s.message}
                  </p>
                ) : (
                  <SuggestionForm id={s.id} kind={kind} params={s.params as { pct?: number; until?: string; quantity?: number }} metrics={m} today={today} />
                )}
              </article>
            );
          })}
        </div>
      )}

      {done.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="text-xs font-extrabold tracking-[0.12em] text-white/55 uppercase">Decisões aplicadas e o efeito nas vendas</h3>
          <ul className="flex flex-col divide-y divide-white/10 rounded-3xl bg-white/5">
            {done.map((s, i) => {
              const e = effects[i];
              return (
                <li key={s.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 px-5 py-3 text-sm">
                  <span className="flex flex-col">
                    <span className="font-semibold">{s.title}</span>
                    <span className="text-xs text-white/55">
                      {s.status === "erro" ? s.message : `${s.message ?? ""} · ${timeAgo(s.appliedAt ?? s.createdAt, now)}`}
                    </span>
                  </span>
                  {s.status === "erro" ? (
                    <Link href="/admin/integracao" className="text-xs font-bold text-[#FFB4B4]">Ver no monitor →</Link>
                  ) : e === null ? (
                    <span className="text-xs text-white/55">a medir (resultado ao fim de 1 dia)</span>
                  ) : (
                    <span className="text-right text-xs">
                      <span className="text-white/55">vendas/dia </span>
                      {e.before} → <strong>{e.after}</strong>
                      {e.changePct !== null && (
                        <span className={`ml-2 font-extrabold ${e.changePct >= 0 ? "text-lima" : "text-[#FFB4B4]"}`}>
                          {e.changePct >= 0 ? "▲" : "▼"} {Math.abs(e.changePct)}%
                        </span>
                      )}
                      <span className="block text-white/45">{e.days} dias depois vs. antes</span>
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
