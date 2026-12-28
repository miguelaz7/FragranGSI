import Bottle from "@/components/Bottle";
import type { BottleInfo } from "@/lib/bottle";

type Props = {
  name: string;
  tint: string;
  code: string; // material SAP 
  info: BottleInfo | null; // ficha: família e frasco personalizado
  notes: string[]; // até 4 notas, a flutuar à volta do frasco
};

// Cores das etiquetas das notas (como no mockup)
const NOTE_STYLES = [
  "top-[12%] left-[7%] bg-white [animation-duration:5s]",
  "top-[20%] right-[8%] bg-floral [animation-duration:6s] [animation-delay:-2s]",
  "bottom-[22%] left-[9%] bg-lima [animation-duration:5.5s] [animation-delay:-1s]",
  "bottom-[12%] right-[10%] bg-white [animation-duration:6.5s] [animation-delay:-3s]",
];

// Imagem da página de produto: o frasco ilustrado com as notas à volta.
export function ProductGallery({ name, tint, code, info, notes }: Props) {
  return (
    <div className="flex min-w-0 flex-[1_1_520px] flex-col gap-3">
      <div className="relative flex h-[clamp(420px,60vw,640px)] items-center justify-center overflow-hidden rounded-section" style={{ background: tint }}>
        <div aria-hidden className="absolute aspect-square w-[min(440px,84%)] rounded-full bg-white/45" />
        <div className="relative animate-float">
          <Bottle code={code} info={info} width={300} label={`Frasco de ${name}`} className="h-auto max-w-[58vw]" />
        </div>
        {notes.slice(0, 4).map((n, i) => (
          <span
            key={n}
            className={`absolute animate-float rounded-full px-4.5 py-3 text-[15px] font-extrabold text-ink shadow-[0_16px_32px_-20px_rgba(22,18,29,0.6)] ${NOTE_STYLES[i]}`}
          >
            {n}
          </span>
        ))}
      </div>
    </div>
  );
}
