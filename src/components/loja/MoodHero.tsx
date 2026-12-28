"use client";

import Link from "next/link";
import { useState } from "react";
import { FAMILY_STYLES, MOODS, type MoodKey } from "@/lib/design";
import Bottle from "@/components/Bottle";
import type { BottleInfo } from "@/lib/bottle";
import { ButtonLink } from "@/components/ui/Button";
import { Accent } from "@/components/ui/Title";
import { ArrowIcon, SparkleIcon } from "@/components/ui/icons";

/** Perfume mostrado no hero para um mood (dados reais, preparados no servidor). */
export type HeroPick = {
  sapProduct: string;
  bottle: BottleInfo | null;
  name: string;
  family: string;
  notes: string;
  price: string;
};

// Hero da página inicial: "Hoje apetece-me algo…" muda a cor do fundo e o perfume
// sugerido. Client Component por causa do mood escolhido (estado local).
export function MoodHero({ picks }: { picks: Partial<Record<MoodKey, HeroPick | null>> }) {
  const [moodKey, setMoodKey] = useState<MoodKey>("intenso");
  const mood = MOODS.find((m) => m.key === moodKey)!;
  const pick = picks[moodKey] ?? null;

  return (
    <section id="loja" tabIndex={-1} className="scroll-mt-4 px-[clamp(16px,3vw,40px)] pt-10 outline-none">
      <div
        className="relative flex flex-wrap items-center gap-10 overflow-hidden rounded-section p-[clamp(28px,5vw,64px)] transition-colors duration-500"
        style={{ background: mood.bg, color: mood.fg }}
      >
        <div className="relative flex flex-[1_1_460px] flex-col gap-7">
          <span className="inline-flex items-center gap-2 self-start rounded-full bg-lima px-3.5 py-2 text-[13px] font-bold text-ink">
            <SparkleIcon /> Perfumaria online · stock em tempo real
          </span>
          <h2 className="title text-[clamp(52px,7vw,104px)] tracking-[-0.045em] text-balance">
            Um perfume para cada <Accent>versão de ti.</Accent>
          </h2>
          <p className="max-w-[460px] text-lg leading-relaxed">
            Diz-nos o que te apetece hoje e mostramos o perfume certo, escolhido entre os que temos em stock.
          </p>
          <div className="flex flex-col gap-3">
            <span id="mood-label" className="text-[13px] font-bold tracking-widest uppercase">Hoje apetece-me algo…</span>
            <div role="group" aria-labelledby="mood-label" className="flex flex-wrap gap-2.5">
              {MOODS.map((m) => {
                const on = m.key === moodKey;
                return (
                  <button
                    key={m.key}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setMoodKey(m.key)}
                    className="btn-lift h-12 cursor-pointer rounded-full border-2 px-5.5 text-[15px] font-bold"
                    style={{ borderColor: mood.fg, background: on ? mood.fg : "transparent", color: on ? mood.bg : mood.fg }}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="flex flex-wrap gap-3">
            <ButtonLink href="/catalogo" variant="lima" size="lg">Ver todos os perfumes<ArrowIcon /></ButtonLink>
            <ButtonLink href="/assistente" variant="outline" size="lg">Fazer o quiz de 30 s</ButtonLink>
          </div>
        </div>

        {/* data-hero-palco / data-hero-frasco: onde aterra o frasco da cortina (EntryCurtain) */}
        <div data-hero-palco className="relative flex min-h-[580px] flex-[1_1_440px] items-center justify-center">
          <div aria-hidden className="absolute aspect-square w-[min(470px,90%)] rounded-full bg-white/22" />
          {/* Anel de texto a girar */}
          <svg aria-hidden viewBox="0 0 560 560" className="absolute h-auto w-[min(560px,100%)] animate-spin-slow">
            <defs>
              <path id="anel-hero" d="M280,280 m-250,0 a250,250 0 1,1 500,0 a250,250 0 1,1 -500,0" />
            </defs>
            <text fill={mood.fg} className="font-display text-[17px] font-extrabold tracking-[10px]">
              <textPath href="#anel-hero">FRAGRANGSI ✦ PERFUMARIA ONLINE ✦ STOCK EM TEMPO REAL ✦ FATURA NA HORA ✦</textPath>
            </text>
          </svg>
          <div data-hero-frasco className="relative animate-float">
            <Bottle
              // Sem perfume (catálogo a carregar ou sem stock): frasco na cor da família do mood
              code={pick?.sapProduct}
              info={pick?.bottle}
              style={pick ? undefined : { liquid: FAMILY_STYLES[mood.families[0]].strong, shape: "square" }}
              width={290}
              label={pick ? `Frasco de ${pick.name}` : undefined}
              className="h-auto max-w-[60vw]"
            />
          </div>
          <span className="absolute top-[6%] left-[2%] flex size-31 -rotate-12 items-center justify-center rounded-full bg-lima p-3.5 text-center font-display text-base leading-[1.05] font-extrabold text-ink">
            {mood.sticker}
          </span>
          {pick && (
            <Link
              href={`/produto/${encodeURIComponent(pick.sapProduct)}`}
              className="lift absolute right-0 bottom-0 flex w-68 flex-col gap-1 rounded-3xl bg-white px-5 py-4.5 text-ink shadow-[0_24px_48px_-24px_rgba(22,18,29,0.55)]"
            >
              <span className="text-xs font-bold tracking-[0.08em] text-muted uppercase">{pick.family}</span>
              <span className="font-display text-2xl font-extrabold tracking-[-0.02em]">{pick.name}</span>
              <span className="text-[13px] text-muted">{pick.notes}</span>
              <span className="mt-2.5 flex items-center justify-between">
                <span className="text-xl font-extrabold">{pick.price}</span>
                <span className="inline-flex items-center gap-1.5 text-sm font-bold text-link">Ver perfume<ArrowIcon size={16} /></span>
              </span>
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}
