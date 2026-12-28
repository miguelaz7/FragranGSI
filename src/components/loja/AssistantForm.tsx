"use client";

import Link from "next/link";
import { Suspense, use, useEffect, useRef, useState } from "react";
import { formatEur } from "@/lib/format";
import { familyStyle } from "@/lib/design";
import { MAX_TEXT, QUESTIONS, type Answers, type RecommendResult } from "@/lib/assistant-options";
import Bottle from "@/components/Bottle";
import type { BottleInfo } from "@/lib/bottle";
import { ArrowIcon, SparkleIcon } from "@/components/ui/icons";
import { QuickAdd } from "./QuickAdd";

// Dica e cor de cada opção (só apresentação; os valores enviados à API são os de QUESTIONS)
const OPTION_STYLE: Record<string, { hint: string; color: string }> = {
  "Dia a dia": { hint: "Aulas, passeios", color: "#FFC300" },
  Trabalho: { hint: "Reuniões, escritório", color: "#2F6B4F" },
  Noite: { hint: "Jantar, festa", color: "#5B2EFF" },
  "Ocasião especial": { hint: "Casamento, gala", color: "#16121D" },
  Frescas: { hint: "Citrinos, mar", color: "#2BB3F0" },
  Florais: { hint: "Rosa, íris", color: "#FF4F9A" },
  Doces: { hint: "Baunilha, âmbar", color: "#FF7A1A" },
  Amadeiradas: { hint: "Cedro, vetiver", color: "#2F6B4F" },
  Suave: { hint: "Só para ti", color: "#E9DDFF" },
  Moderada: { hint: "Nota-se ao perto", color: "#B76BFF" },
  Intensa: { hint: "Deixa rasto", color: "#5B2EFF" },
};

const CheckIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
);

// Quiz + sugestões do assistente. Envia as respostas para a API Route
// /api/recomendar, que escolhe os perfumes no servidor (IA ou regras).
// As sugestões atualizam-se sozinhas depois de cada resposta (com uma pequena
// pausa, para não fazer um pedido por clique); o texto livre envia-se com o botão.
// bottles: família e frasco de cada perfume (só para o desenho). Chega como promessa
// para o quiz aparecer logo, sem esperar pelo catálogo.
type Bottles = Promise<Record<string, BottleInfo | null>>;

function RecBottle({ sapProduct, bottles, href }: { sapProduct: string; bottles: Bottles; href: string }) {
  const info = use(bottles)[sapProduct];
  return (
    <Link
      href={href}
      tabIndex={-1}
      aria-hidden
      className="flex h-34 w-26 shrink-0 items-end justify-center rounded-[20px]"
      style={{ background: familyStyle(info?.family).tint }}
    >
      <Bottle code={sapProduct} info={info} width={82} className="mb-1.5" />
    </Link>
  );
}

export function AssistantForm({ bottles }: { bottles: Bottles }) {
  const [answers, setAnswers] = useState<Answers>({});
  const [result, setResult] = useState<RecommendResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const pending = useRef<AbortController | null>(null);

  async function ask(a: Answers) {
    pending.current?.abort(); // só conta a resposta do último pedido
    const controller = new AbortController();
    pending.current = controller;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/recomendar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(a),
        signal: controller.signal,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Não foi possível obter sugestões.");
      setResult(data);
    } catch (err) {
      if ((err as Error).name === "AbortError") return;
      setError((err as Error).message);
      setResult(null);
    } finally {
      if (pending.current === controller) setLoading(false);
    }
  }

  // Sugestões "em tempo real": 600 ms depois da última escolha
  const choiceKey = JSON.stringify([answers.ocasiao, answers.notas, answers.intensidade]);
  useEffect(() => {
    const chosen = QUESTIONS.some((q) => answers[q.key]);
    if (!chosen) return;
    const timer = setTimeout(() => ask(answers), 600);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só as escolhas disparam o pedido (o texto vai pelo botão)
  }, [choiceKey]);

  const answered = QUESTIONS.filter((q) => answers[q.key]).length;
  const summary = QUESTIONS.map((q) => answers[q.key]).filter(Boolean) as string[];

  return (
    <div className="flex flex-wrap items-start gap-8">
      <section aria-labelledby="quiz-title" className="flex min-w-0 flex-[1_1_560px] flex-col gap-5">
        <span className="inline-flex items-center gap-2 self-start rounded-full bg-lima px-3.5 py-2 text-[13px] font-extrabold">
          <SparkleIcon /> Assistente com IA
        </span>
        <h1 id="quiz-title" className="title text-[clamp(48px,6vw,84px)] tracking-[-0.05em]">
          Vamos encontrar o <span className="font-accent font-normal italic tracking-[-0.02em]">teu perfume.</span>
        </h1>
        <p className="max-w-[540px] text-lg leading-normal text-muted">
          Três perguntas rápidas. As sugestões mudam enquanto respondes e vêm só de perfumes em stock.
        </p>
        <div className="flex items-center gap-3.5 py-1.5">
          <div aria-hidden className="h-2.5 flex-auto overflow-hidden rounded-full bg-[#ECE7F4]">
            <div className="h-full rounded-full bg-violeta transition-[width] duration-300" style={{ width: `${(answered / 3) * 100}%` }} />
          </div>
          <span aria-live="polite" className="text-sm font-bold whitespace-nowrap">{answered} de 3 respondidas</span>
        </div>

        {QUESTIONS.map((q, i) => {
          const done = !!answers[q.key];
          return (
            <div key={q.key} role="group" aria-labelledby={`q-${q.key}`} className="flex flex-col gap-4 rounded-[32px] border-2 border-linha-2 p-6">
              <div className="flex items-center gap-3">
                <span aria-hidden className={`flex size-9 shrink-0 items-center justify-center rounded-full font-extrabold ${done ? "bg-lima text-ink" : "bg-ink text-white"}`}>
                  {i + 1}
                </span>
                <span id={`q-${q.key}`} className="font-display text-2xl font-extrabold tracking-[-0.02em]">{q.title}</span>
              </div>
              <div className="grid grid-cols-[repeat(auto-fit,minmax(min(140px,100%),1fr))] gap-2.5">
                {q.options.map((label) => {
                  const on = answers[q.key] === label;
                  const style = OPTION_STYLE[label];
                  return (
                    <button
                      key={label}
                      type="button"
                      aria-pressed={on}
                      // Clicar outra vez na opção escolhida desmarca-a
                      onClick={() => setAnswers((a) => ({ ...a, [q.key]: on ? undefined : label }))}
                      className={`btn-lift relative flex min-h-26 cursor-pointer flex-col items-start gap-2 rounded-[20px] border-2 p-4 text-left ${on ? "border-violeta bg-[#F1ECFF]" : "border-[#E8E3F0] bg-white"}`}
                    >
                      <span aria-hidden className="size-5.5 rounded-full shadow-[0_0_0_3px_#fff,0_0_0_4px_#E2DCEC]" style={{ background: style?.color }} />
                      <span className="text-base font-extrabold">{label}</span>
                      {style && <span className="text-[13px] text-muted">{style.hint}</span>}
                      {on && (
                        <span aria-hidden className="absolute top-3 right-3 flex size-6.5 items-center justify-center rounded-full bg-lima text-ink">
                          <CheckIcon />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            ask(answers);
          }}
          className="flex flex-col gap-3 rounded-[32px] bg-nevoa p-6"
        >
          <label htmlFor="livre" className="font-display text-[22px] font-extrabold tracking-[-0.02em]">Ou explica por palavras tuas</label>
          <div className="flex items-end gap-2.5">
            <textarea
              id="livre"
              rows={2}
              maxLength={MAX_TEXT}
              value={answers.texto ?? ""}
              onChange={(e) => setAnswers((a) => ({ ...a, texto: e.target.value }))}
              placeholder="Ex.: algo fresco para o verão, para oferecer ao meu pai"
              className="min-w-0 flex-auto resize-y rounded-[20px] border-2 border-linha bg-white px-4 py-3.5 text-[15px] leading-normal placeholder:text-muted"
            />
            <button
              type="submit"
              aria-label="Pedir sugestões"
              disabled={loading}
              className="btn-lift flex size-14 shrink-0 cursor-pointer items-center justify-center rounded-full bg-violeta text-white disabled:opacity-60"
            >
              <ArrowIcon size={22} />
            </button>
          </div>
        </form>
      </section>

      <aside aria-labelledby="sug-title" className="flex min-w-0 flex-[1_1_420px] flex-col gap-4.5 rounded-section bg-ink p-8 text-white lg:sticky lg:top-6">
        <div className="flex flex-col gap-3">
          <h2 id="sug-title" className="font-display text-4xl font-extrabold tracking-[-0.03em]">As tuas sugestões</h2>
          <div className="flex flex-wrap gap-1.5">
            {summary.length > 0 ? (
              summary.map((t) => <span key={t} className="rounded-full bg-lima px-3 py-1.5 text-[13px] font-bold text-ink">{t}</span>)
            ) : (
              <span className="text-sm text-muted-escuro">Responde às perguntas para afinar as sugestões.</span>
            )}
          </div>
        </div>

        <div aria-live="polite" aria-busy={loading} className={`flex flex-col gap-3.5 transition-opacity ${loading ? "opacity-60" : ""}`}>
          {loading && !result && <p className="text-sm text-muted-claro">A procurar entre os perfumes em stock…</p>}
          {error && <p role="alert" className="rounded-2xl bg-erro-bg p-4 text-sm font-semibold text-erro">{error}</p>}
          {result && result.recs.length === 0 && (
            <p className="text-muted-claro">Nenhum dos perfumes em stock corresponde bem ao que procuras.</p>
          )}
          {result?.recs.map((r, i) => {
            const href = `/produto/${encodeURIComponent(r.sapProduct)}`;
            return (
              <div key={r.sapProduct} className="flex gap-4 rounded-card bg-ink-2 p-3.5">
                <Suspense fallback={<span className="h-34 w-26 shrink-0 rounded-[20px] bg-nevoa" />}>
                  <RecBottle sapProduct={r.sapProduct} bottles={bottles} href={href} />
                </Suspense>
                <div className="flex min-w-0 flex-auto flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-extrabold text-muted-escuro">N.º {i + 1}</span>
                    <span className="rounded-full bg-lima px-2.5 py-1 text-xs font-extrabold text-ink">{r.match}</span>
                  </div>
                  <Link href={href} className="font-display text-[22px] font-extrabold tracking-[-0.02em] hover:text-lima">{r.name}</Link>
                  <span className="text-sm leading-normal text-muted-claro">{r.why}</span>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <span className="text-[17px] font-extrabold">{formatEur(r.price)}</span>
                    <QuickAdd sapProduct={r.sapProduct} name={r.name} variant="pill" />
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {result && (
          <span className="flex items-start gap-2 text-[13px] leading-normal text-muted-escuro">
            <SparkleIcon size={16} className="mt-0.5 shrink-0" />
            {result.source === "ia"
              ? "Sugestões geradas com IA a partir das notas olfativas do catálogo. Só aparecem perfumes em stock."
              : "Sugestões calculadas a partir das notas olfativas do catálogo. Só aparecem perfumes em stock."}
          </span>
        )}
        <Link href="/catalogo" className="btn-lift flex h-13 items-center justify-center rounded-full border-2 border-white text-[15px] font-bold">
          Ver todos os perfumes
        </Link>
      </aside>
    </div>
  );
}
