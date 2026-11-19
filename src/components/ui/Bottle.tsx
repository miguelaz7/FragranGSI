import type { BottleShape } from "@/lib/design";

// Frasco ilustrado (SVG, viewBox 160×220): tampa, gargalo, corpo com o líquido,
// reflexos e rótulo branco. A forma e as cores vêm de bottleFor() em lib/design.ts.

// largura, altura, raio dos cantos, largura da tampa
const SHAPES: Record<BottleShape, [number, number, number, number]> = {
  square: [104, 124, 18, 48],
  slim: [70, 150, 12, 36],
  round: [118, 118, 59, 40],
  tall: [86, 140, 34, 50],
  wide: [124, 104, 22, 64],
};

type BottleProps = {
  liquid: string;
  shape?: BottleShape;
  cap?: string;
  width?: number; // a altura segue a proporção 160×220
  label?: string; // com label, o SVG é uma imagem acessível; sem label, é decorativo
  simple?: boolean; // sem sombra nem reflexos (miniaturas)
  className?: string;
};

export function Bottle({ liquid, shape = "square", cap = "#16121D", width = 160, label, simple = false, className }: BottleProps) {
  const [w, h, r, capW] = SHAPES[shape];
  const round = shape === "round";
  const x = 80 - w / 2;
  const y = 206 - h;
  const colW = Math.round(capW * 0.62);
  const colY = y - 10;
  const capH = 30;
  const capY = colY - capH + 2;
  const lw = Math.round(w * 0.62);
  const lx = 80 - lw / 2;
  const ly = Math.round(y + h * (round ? 0.46 : 0.5) - 4);
  const tw = lw - 16;

  return (
    <svg
      width={width}
      height={Math.round((width * 220) / 160)}
      viewBox="0 0 160 220"
      className={className}
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
    >
      {!simple && <ellipse cx="80" cy="212" rx={Math.round(w * 0.46)} ry="6" fill="#16121D" opacity="0.14" />}
      <rect x={80 - capW / 2} y={capY} width={capW} height={capH} rx="7" fill={cap} />
      <rect x={80 - colW / 2} y={colY} width={colW} height="12" rx="2" fill="#E7E2EE" />
      <rect x={x} y={y} width={w} height={h} rx={r} fill={liquid} />
      <rect
        x={round ? x + w * 0.25 : x + 6}
        y={y + (round ? 10 : 6)}
        width={round ? w * 0.5 : w - 12}
        height={round ? 22 : Math.round(h * 0.26)}
        rx={round ? 11 : Math.max(r - 6, 4)}
        fill="#FFFFFF"
        opacity="0.3"
      />
      {!simple && (
        <rect x={x + (round ? 18 : 10)} y={y + (round ? 34 : 16)} width="9" height={h - (round ? 68 : 44)} rx="4.5" fill="#FFFFFF" opacity="0.5" />
      )}
      <rect x={lx} y={ly} width={lw} height="34" rx="6" fill="#FFFFFF" />
      {!simple && (
        <>
          <rect x={lx + 8} y={ly + 11} width={tw} height="5" rx="2.5" fill="#16121D" />
          <rect x={lx + 8} y={ly + 21} width={Math.round(tw * 0.55)} height="4" rx="2" fill="#16121D" opacity="0.4" />
        </>
      )}
    </svg>
  );
}
