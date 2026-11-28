// components/Bottle.tsx — frasco "realista" desenhado em SVG (igual aos mockups do canvas)
import { useId } from "react";

export type BottleShape = "square" | "slim" | "round" | "tall" | "wide";

export type BottleStyle = { liquid: string; shape: BottleShape; cap: string };

// Estilo de cada perfume da ficha da coleção (chave = material SAP)
export const bottleStyles: Record<string, BottleStyle> = {
  "PERF001-093": { liquid: "#E8A33D", shape: "square", cap: "#16121D" }, // Âmbar Amadeirado
  "PERF002-093": { liquid: "#F7C9A6", shape: "round", cap: "#D9A93A" },  // Flor de Laranjeira
  "PERF003-093": { liquid: "#5F7E96", shape: "tall", cap: "#1E2A44" },   // Cedro Atlântico
  "PERF004-093": { liquid: "#B7CF8A", shape: "wide", cap: "#C79B62" },   // Figo Verde
  "PERF005-093": { liquid: "#7A1530", shape: "square", cap: "#16121D" }, // Rosa Noturna
  "PERF006-093": { liquid: "#F2E27A", shape: "slim", cap: "#F4F1FA" },   // Limão do Algarve
  "PERF007-093": { liquid: "#6B3A1E", shape: "wide", cap: "#9C7A4A" },   // Couro & Tabaco
  "PERF008-093": { liquid: "#BFE3F2", shape: "tall", cap: "#C9CED6" },   // Brisa Salgada
  "PERF009-093": { liquid: "#C9B3E6", shape: "round", cap: "#F4F1FA" },  // Íris Pó
  "PERF010-093": { liquid: "#C8D27A", shape: "slim", cap: "#16121D" },   // Chá Verde & Mate
  "PERF011-093": { liquid: "#5A2A12", shape: "square", cap: "#D9A93A" }, // Oud Imperial
};

const DEFAULT_STYLE: BottleStyle = { liquid: "#E8A33D", shape: "square", cap: "#16121D" };

// Mistura uma cor com branco (amt > 0) ou preto (amt < 0)
function shade(hex: string, amt: number) {
  const n = parseInt(hex.slice(1), 16);
  let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const t = amt < 0 ? 0 : 255, p = Math.abs(amt);
  r = Math.round((t - r) * p + r);
  g = Math.round((t - g) * p + g);
  b = Math.round((t - b) * p + b);
  return "#" + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
}

const SHAPES: Record<BottleShape, [number, number, number, number]> = {
  // largura, altura, raio dos cantos, largura da tampa
  square: [104, 124, 16, 48],
  slim: [70, 150, 12, 36],
  round: [118, 118, 59, 40],
  tall: [86, 140, 30, 50],
  wide: [124, 104, 20, 64],
};

type Props = {
  /** Material SAP (ex.: "PERF001-093"); usa o estilo da tabela acima */
  code?: string;
  /** Ou passa o estilo diretamente */
  style?: Partial<BottleStyle>;
  /** Largura em px (a altura é proporcional, 160×220) */
  width?: number;
  /** Texto alternativo; sem ele o frasco é decorativo */
  label?: string;
  className?: string;
  /**
   * Face lateral do vidro (frasco a rodar em 3D): largura em unidades do viewBox
   * e de que lado aparece. Sem esta prop, o frasco é visto de frente.
   */
  side?: { width: number; right: boolean };
  /** Posição x (viewBox 160×220) do reflexo principal; o secundário fica em espelho */
  highlightX?: number;
  /** Posição x da sombra no chão (por omissão, 80 = centro) */
  shadowX?: number;
  /** Inclinação da superfície do líquido, em graus (o líquido fica recortado pelo vidro) */
  liquidTilt?: number;
  /** Vidro mais transparente e sombra mais escura, para fundos escuros */
  onDark?: boolean;
};

// Os elementos que mexem quando o frasco roda têm data-fg="…": quem anima (EntryCurtain)
// pode alterá-los com setAttribute em cada frame, sem voltar a renderizar o React.
// sideGeometry() devolve as mesmas contas para quem anima.
export function sideGeometry(shape: BottleShape, sideW: number, right: boolean) {
  const [w, , , capW] = SHAPES[shape];
  const x = 80 - w / 2, capX = 80 - capW / 2, capSideW = (sideW * 10) / 22;
  return {
    x: right ? x + w - 4 : x - sideW + 4,
    capX: right ? capX + capW - 2 : capX - capSideW + 2,
    capW: capSideW,
  };
}

export default function Bottle({ code, style, width = 160, label, className, side, highlightX, shadowX, liquidTilt, onDark }: Props) {
  const uid = useId().replace(/:/g, "");
  const s = { ...DEFAULT_STYLE, ...(code ? bottleStyles[code] : undefined), ...style };
  const [w, h, r, capW] = SHAPES[s.shape];
  const round = s.shape === "round";
  const x = 80 - w / 2, y = 206 - h;
  const colW = Math.round(capW * 0.62), colY = y - 10, capH = 32, capY = colY - capH + 2;
  const t = 5, base = round ? 8 : 14;
  const lqY = y + Math.round(h * (round ? 0.2 : 0.17));
  const lw = Math.round(w * 0.6), lh = 30, lx = 80 - lw / 2;
  const ly = Math.round(y + h * (round ? 0.47 : 0.5) - lh / 2 + 4);
  const fs = Math.max(6, Math.round(lw * 0.13));
  const id = (k: string) => `fgb-${uid}-${k}`;
  const hlX = highlightX ?? x + (round ? 16 : 7);
  const hl2X = highlightX !== undefined ? 152 - highlightX : x + w - (round ? 22 : 12);
  const sg = side ? sideGeometry(s.shape, side.width, side.right) : null;
  const lqH = y + h - base - lqY;

  return (
    <svg
      width={width}
      height={Math.round((width * 220) / 160)}
      viewBox="0 0 160 220"
      className={className}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <defs>
        <radialGradient id={id("sh")} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={onDark ? "#000000" : "#16121D"} stopOpacity={onDark ? 0.55 : 0.35} />
          <stop offset="100%" stopColor="#16121D" stopOpacity={0} />
        </radialGradient>
        <linearGradient id={id("lq")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={shade(s.liquid, 0.3)} />
          <stop offset="55%" stopColor={s.liquid} />
          <stop offset="100%" stopColor={shade(s.liquid, -0.3)} />
        </linearGradient>
        <linearGradient id={id("gl")} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity={0.55} />
          <stop offset="9%" stopColor="#FFFFFF" stopOpacity={0.08} />
          <stop offset="50%" stopColor="#FFFFFF" stopOpacity={0} />
          <stop offset="88%" stopColor="#16121D" stopOpacity={0.16} />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity={0.4} />
        </linearGradient>
        <linearGradient id={id("cp")} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor={shade(s.cap, -0.35)} />
          <stop offset="30%" stopColor={shade(s.cap, 0.5)} />
          <stop offset="55%" stopColor={s.cap} />
          <stop offset="100%" stopColor={shade(s.cap, -0.35)} />
        </linearGradient>
        {liquidTilt !== undefined && (
          <clipPath id={id("in")}>
            <rect x={x + t} y={y + t} width={w - 2 * t} height={h - base - t} rx={Math.max(r - t, 3)} />
          </clipPath>
        )}
      </defs>

      {/* sombra e reflexo colorido no chão */}
      <ellipse data-fg="shadow" cx={shadowX ?? 80} cy="210" rx={Math.round(w * 0.62)} ry="7" fill={`url(#${id("sh")})`} />
      <ellipse cx="80" cy="207" rx={Math.round(w * 0.42)} ry="4" fill={s.liquid} opacity={0.35} />

      {/* face lateral (só com a prop side): tira de vidro com líquido e lado da tampa */}
      {sg && (
        <>
          <rect data-fg="cap-side" x={sg.capX} y={capY} width={sg.capW} height={capH} rx={3} fill={shade(s.cap, -0.35)} />
          <rect data-fg="side" x={sg.x} y={y + 2} width={side!.width} height={h - 4} rx={6} fill="#FFFFFF" fillOpacity={0.14} stroke="#FFFFFF" strokeOpacity={0.2} />
          <rect data-fg="side-liquid" x={sg.x} y={lqY + 1} width={side!.width} height={lqH - 2} rx={4} fill={shade(s.liquid, -0.3)} opacity={0.9} />
        </>
      )}

      {/* gargalo e tampa */}
      <rect x={80 - colW / 2} y={colY} width={colW} height={12} rx={2} fill={`url(#${id("cp")})`} />
      <rect x={80 - capW / 2} y={capY} width={capW} height={capH} rx={5} fill={`url(#${id("cp")})`} />
      <rect x={80 - capW / 2 + 4} y={capY + 3} width={capW - 8} height={3} rx={1.5} fill="#FFFFFF" opacity={0.35} />

      {/* vidro, líquido e base grossa */}
      <rect
        x={x} y={y} width={w} height={h} rx={r} fill="#FFFFFF"
        fillOpacity={onDark ? 0.16 : 0.45} stroke={onDark ? "#FFFFFF" : "#16121D"} strokeOpacity={onDark ? 0.3 : 0.12}
      />
      {liquidTilt === undefined ? (
        <>
          <rect x={x + t} y={lqY} width={w - 2 * t} height={lqH} rx={Math.max(r - t, 3)} fill={`url(#${id("lq")})`} />
          <rect x={x + t} y={lqY} width={w - 2 * t} height={3} rx={1.5} fill={shade(s.liquid, 0.55)} opacity={0.9} />
        </>
      ) : (
        // Líquido largo, rodado à volta do centro e recortado pelo interior do vidro
        <g clipPath={`url(#${id("in")})`}>
          <g data-fg="liquid" transform={`rotate(${liquidTilt} 80 150)`}>
            <rect x={-30} y={lqY} width={220} height={170} fill={`url(#${id("lq")})`} />
            <rect x={-30} y={lqY} width={220} height={3} fill={shade(s.liquid, 0.55)} opacity={0.9} />
          </g>
        </g>
      )}
      <rect
        x={round ? x + w * 0.3 : x + t}
        y={y + h - base - 1}
        width={round ? w * 0.4 : w - 2 * t}
        height={base}
        rx={Math.min(r, 10)}
        fill="#FFFFFF"
        opacity={0.35}
      />

      {/* reflexos do vidro */}
      <rect x={x} y={y} width={w} height={h} rx={r} fill={`url(#${id("gl")})`} />
      <rect data-fg="hl" x={hlX} y={y + (round ? 30 : 10)} width={5} height={h - (round ? 60 : 30)} rx={2.5} fill="#FFFFFF" opacity={0.75} />
      <rect data-fg="hl2" x={hl2X} y={y + (round ? 40 : 16)} width={3} height={h - (round ? 80 : 48)} rx={1.5} fill="#FFFFFF" opacity={0.35} />

      {/* etiqueta */}
      <rect x={lx} y={ly} width={lw} height={lh} rx={3} fill="#FBF9F6" />
      <text x={80} y={ly + 17} textAnchor="middle" fontFamily="var(--font-dm-sans), system-ui, sans-serif" fontSize={fs} fontWeight={700} letterSpacing={0.5} fill="#16121D">
        fragranGSI
      </text>
      <rect x={80 - Math.round(lw * 0.18)} y={ly + 22} width={Math.round(lw * 0.36)} height={1.5} fill="#16121D" opacity={0.35} />
    </svg>
  );
}
