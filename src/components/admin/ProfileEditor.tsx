"use client";

import { useState } from "react";
import { MAX_IDEAL, METERS, autoProfile, type MeterKey, type ProfileInfo } from "@/lib/design";

type Props = {
  concentration: string; // o que está escolhido no formulário (valores automáticos)
  family: string;
  info?: ProfileInfo | null;
  error?: string;
};

// Perfil mostrado em "Como é que cheira?". Em automático não envia nenhum campo e a ficha
// guarda null: os valores seguem a concentração e a família.
export function ProfileEditor({ concentration, family, info, error }: Props) {
  const auto = autoProfile(concentration, family);
  const [custom, setCustom] = useState(!!info && (METERS.some((m) => info[m.key] !== null) || !!info.idealFor));
  const [chosen, setChosen] = useState<Record<MeterKey, number>>(() => ({
    intensity: info?.intensity ?? auto.values.intensity,
    longevity: info?.longevity ?? auto.values.longevity,
    projection: info?.projection ?? auto.values.projection,
    sweetness: info?.sweetness ?? auto.values.sweetness,
  }));
  const [ideal, setIdeal] = useState(info?.idealFor ?? auto.ideal.join(", "));
  const values = custom ? chosen : auto.values;

  const toggle = (on: boolean) => {
    // Começa a personalizar a partir dos valores que estão à vista
    if (on) {
      setChosen(auto.values);
      setIdeal(auto.ideal.join(", "));
    }
    setCustom(on);
  };

  return (
    <fieldset className="flex flex-col gap-4 rounded-3xl border-2 border-linha p-5">
      <legend className="px-2 text-[13px] font-bold">Como é que cheira</legend>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={custom} onChange={(e) => toggle(e.target.checked)} className="size-5 accent-violeta" />
        Personalizar o perfil
      </label>
      {!custom && (
        <p className="text-sm text-muted">Automático: a intensidade e a duração seguem a concentração; a projeção, a doçura e as ocasiões seguem a família.</p>
      )}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-4">
        {METERS.map((m) => (
          <label key={m.key} className="flex flex-col gap-1.5 text-[13px] font-semibold">
            <span className="flex justify-between">{m.label}<span className="text-muted">{values[m.key]}/5</span></span>
            <input
              type="range"
              name={m.key}
              min={1}
              max={5}
              value={values[m.key]}
              disabled={!custom} // um campo desligado não é enviado
              onChange={(e) => setChosen({ ...chosen, [m.key]: Number(e.target.value) })}
              className="h-11 w-full cursor-pointer accent-violeta disabled:cursor-default disabled:opacity-50"
            />
          </label>
        ))}
      </div>
      <label className="flex flex-col gap-1.5 text-[13px] font-semibold">
        Ideal para
        <input
          name="idealFor"
          value={custom ? ideal : auto.ideal.join(", ")}
          disabled={!custom}
          onChange={(e) => setIdeal(e.target.value)}
          autoComplete="off"
          className="h-11 w-full rounded-xl border-2 border-linha bg-white px-3.5 text-sm focus:border-violeta focus:outline-none disabled:opacity-60"
        />
        <span className="text-xs font-normal text-muted">Separa com vírgulas, até {MAX_IDEAL} (ex.: Noite, Encontros).</span>
      </label>
      {error && <span role="alert" className="text-xs text-erro">{error}</span>}
    </fieldset>
  );
}
