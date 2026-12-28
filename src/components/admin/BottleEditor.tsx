"use client";

import { useState } from "react";
import Bottle from "@/components/Bottle";
import { BOTTLE_SHAPES, MAX_BOTTLE_LABEL, autoBottleStyle, bottleStyleFor, type BottleInfo } from "@/lib/bottle";
import { familyStyle } from "@/lib/design";

type Props = {
  code: string; // material SAP
  family: string; // o que está escrito no campo da família (cor do automático e do fundo)
  info?: BottleInfo | null;
  error?: string;
};

const colorInput = "h-11 w-16 cursor-pointer rounded-xl border-2 border-linha bg-white p-1";
const label = "flex flex-col gap-1.5 text-[13px] font-semibold";

// Frasco do perfume com pré-visualização. Em automático não envia nenhum campo e a ficha
// guarda null: o frasco segue a coleção ou a família.
export function BottleEditor({ code, family, info, error }: Props) {
  const [custom, setCustom] = useState(
    !!(info?.bottleLiquid || info?.bottleShape || info?.bottleCap || info?.bottleLabel || info?.bottleLabelColor),
  );
  const [chosen, setChosen] = useState(() => bottleStyleFor(code, info));
  const style = custom ? chosen : autoBottleStyle(code, family);
  const set = (change: Partial<typeof chosen>) => setChosen({ ...chosen, ...change });

  const toggle = (on: boolean) => {
    // Começa a personalizar a partir do frasco que está à vista
    if (on) setChosen(autoBottleStyle(code, family));
    setCustom(on);
  };

  return (
    <fieldset className="flex flex-wrap items-stretch gap-6 rounded-3xl border-2 border-linha p-5">
      <legend className="px-2 text-[13px] font-bold">Frasco na loja</legend>
      <div className="flex w-44 shrink-0 items-end justify-center rounded-[20px] p-3" style={{ background: familyStyle(family).tint }}>
        <Bottle style={style} width={140} label="Pré-visualização do frasco" />
      </div>

      <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-4">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={custom} onChange={(e) => toggle(e.target.checked)} className="size-5 accent-violeta" />
          Personalizar o frasco
        </label>
        {!custom ? (
          <p className="text-sm text-muted">Automático: a loja escolhe o frasco (nos perfumes novos, a cor do líquido segue a família olfativa).</p>
        ) : (
          <>
            <div role="radiogroup" aria-label="Forma do frasco" className="flex flex-wrap gap-2">
              {BOTTLE_SHAPES.map((s) => (
                <label
                  key={s.value}
                  className="flex cursor-pointer flex-col items-center gap-1 rounded-2xl border-2 border-linha px-3 py-2 text-xs font-semibold has-checked:border-violeta has-checked:bg-nevoa has-focus-visible:outline-2 has-focus-visible:outline-violeta"
                >
                  <input type="radio" name="bottleShape" value={s.value} checked={style.shape === s.value} onChange={() => set({ shape: s.value })} className="sr-only" />
                  <Bottle style={{ ...style, shape: s.value }} width={40} />
                  {s.label}
                </label>
              ))}
            </div>
            <div className="flex flex-wrap gap-4">
              <label className={label}>
                Líquido
                <input type="color" name="bottleLiquid" value={style.liquid} onChange={(e) => set({ liquid: e.target.value })} className={colorInput} />
              </label>
              <label className={label}>
                Tampa
                <input type="color" name="bottleCap" value={style.cap} onChange={(e) => set({ cap: e.target.value })} className={colorInput} />
              </label>
              <label className={label}>
                Etiqueta
                <input type="color" name="bottleLabelColor" value={style.labelColor} onChange={(e) => set({ labelColor: e.target.value })} className={colorInput} />
              </label>
              <label className={label}>
                Texto da etiqueta
                <input
                  name="bottleLabel"
                  value={style.label}
                  maxLength={MAX_BOTTLE_LABEL}
                  onChange={(e) => set({ label: e.target.value })}
                  autoComplete="off"
                  className="h-11 w-48 rounded-xl border-2 border-linha bg-white px-3.5 text-sm focus:border-violeta focus:outline-none"
                />
              </label>
            </div>
          </>
        )}
        {error && <span role="alert" className="text-xs text-erro">{error}</span>}
      </div>
    </fieldset>
  );
}
