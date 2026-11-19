"use client";

import { useState } from "react";
import type { BottleShape } from "@/lib/design";
import { Bottle } from "@/components/ui/Bottle";

type Props = {
  name: string;
  tint: string;
  bottle: { liquid: string; shape: BottleShape; cap: string };
  photo?: string | null; // foto carregada no backoffice (ficha do produto)
  notes: string[]; // até 4 notas, a flutuar à volta do frasco
};

// Cores das etiquetas das notas (como no mockup)
const NOTE_STYLES = [
  "top-[12%] left-[7%] bg-white [animation-duration:5s]",
  "top-[20%] right-[8%] bg-floral [animation-duration:6s] [animation-delay:-2s]",
  "bottom-[22%] left-[9%] bg-lima [animation-duration:5.5s] [animation-delay:-1s]",
  "bottom-[12%] right-[10%] bg-white [animation-duration:6.5s] [animation-delay:-3s]",
];

// Galeria da página de produto: frasco ilustrado e, se existir, a foto real.
export function ProductGallery({ name, tint, bottle, photo, notes }: Props) {
  const [view, setView] = useState<"frasco" | "foto">("frasco");
  const showPhoto = view === "foto" && photo;

  return (
    <div className="flex min-w-0 flex-[1_1_520px] flex-col gap-3">
      <div className="relative flex h-[clamp(420px,60vw,640px)] items-center justify-center overflow-hidden rounded-section" style={{ background: tint }}>
        {showPhoto ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo} alt={`Fotografia de ${name}`} className="size-full object-cover" />
        ) : (
          <>
            <div aria-hidden className="absolute aspect-square w-[min(440px,84%)] rounded-full bg-white/45" />
            <div className="relative animate-float">
              <Bottle {...bottle} width={300} label={`Frasco de ${name}`} className="h-auto max-w-[58vw]" />
            </div>
            {notes.slice(0, 4).map((n, i) => (
              <span
                key={n}
                className={`absolute animate-float rounded-full px-4.5 py-3 text-[15px] font-extrabold text-ink shadow-[0_16px_32px_-20px_rgba(22,18,29,0.6)] ${NOTE_STYLES[i]}`}
              >
                {n}
              </span>
            ))}
          </>
        )}
      </div>
      {photo && (
        <div role="group" aria-label="Imagens do produto" className="grid grid-cols-4 gap-3">
          {(["frasco", "foto"] as const).map((v) => {
            const on = view === v;
            return (
              <button
                key={v}
                type="button"
                aria-pressed={on}
                aria-label={v === "frasco" ? "Imagem 1: frasco" : "Imagem 2: fotografia"}
                onClick={() => setView(v)}
                className={`btn-lift flex h-24 cursor-pointer items-end justify-center overflow-hidden rounded-[20px] border-3 ${on ? "border-violeta" : "border-transparent"}`}
                style={{ background: tint }}
              >
                {v === "frasco" ? (
                  <Bottle {...bottle} width={52} simple className="mb-1.5" />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={photo} alt="" className="size-full object-cover" />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
