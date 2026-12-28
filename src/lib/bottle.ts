// Aspeto do frasco ilustrado de cada perfume (desenhado em components/Bottle.tsx).
// Ordem: o que foi escolhido na ficha (backoffice) → o frasco da coleção → um automático,
// com o líquido na cor da família e a forma e a tampa a variar com o código.
import { familyStyle } from "@/lib/design";

export const BOTTLE_SHAPES = [
  { value: "square", label: "Quadrado" },
  { value: "round", label: "Redondo" },
  { value: "tall", label: "Alto" },
  { value: "wide", label: "Largo" },
  { value: "slim", label: "Fino" },
] as const;

export type BottleShape = (typeof BOTTLE_SHAPES)[number]["value"];

export type BottleStyle = {
  liquid: string;
  shape: BottleShape;
  cap: string;
  label: string; // texto da etiqueta
  labelColor: string;
};

export const MAX_BOTTLE_LABEL = 14; // caracteres que cabem na etiqueta

/** Campos da ficha (ProductInfo) que decidem o frasco. */
export type BottleInfo = {
  family: string;
  bottleLiquid: string | null;
  bottleShape: string | null;
  bottleCap: string | null;
  bottleLabel: string | null;
  bottleLabelColor: string | null;
};

/** Só os campos do frasco, para enviar a um Client Component. */
export const pickBottleInfo = (i: BottleInfo): BottleInfo => ({
  family: i.family,
  bottleLiquid: i.bottleLiquid,
  bottleShape: i.bottleShape,
  bottleCap: i.bottleCap,
  bottleLabel: i.bottleLabel,
  bottleLabelColor: i.bottleLabelColor,
});

const LABEL = { label: "fragranGSI", labelColor: "#FBF9F6" };

export const DEFAULT_BOTTLE: BottleStyle = { liquid: "#E8A33D", shape: "square", cap: "#16121D", ...LABEL };

// Estilo de cada perfume da coleção inicial (chave = material SAP)
const COLLECTION: Record<string, Pick<BottleStyle, "liquid" | "shape" | "cap">> = {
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

const AUTO_CAPS = ["#16121D", "#D9A93A", "#C9CED6", "#F4F1FA"];

export const isHexColor = (s: string) => /^#[0-9a-f]{6}$/i.test(s);
export const isBottleShape = (s: string | null | undefined): s is BottleShape => BOTTLE_SHAPES.some((b) => b.value === s);

/** Frasco sem personalização: o da coleção ou um calculado (sempre o mesmo para o mesmo código). */
export function autoBottleStyle(code: string, family?: string | null): BottleStyle {
  const known = COLLECTION[code];
  if (known) return { ...known, ...LABEL };
  const n = Number(code.match(/\d+/)?.[0] ?? 0); // "PERF012-093" → 12
  return {
    liquid: familyStyle(family).strong,
    shape: BOTTLE_SHAPES[n % BOTTLE_SHAPES.length].value,
    cap: AUTO_CAPS[n % AUTO_CAPS.length],
    ...LABEL,
  };
}

/** Frasco de um perfume, com as escolhas da ficha por cima do automático. */
export function bottleStyleFor(code: string, info?: BottleInfo | null): BottleStyle {
  const auto = autoBottleStyle(code, info?.family);
  return {
    liquid: info?.bottleLiquid ?? auto.liquid,
    shape: isBottleShape(info?.bottleShape) ? info.bottleShape : auto.shape,
    cap: info?.bottleCap ?? auto.cap,
    label: info?.bottleLabel ?? auto.label,
    labelColor: info?.bottleLabelColor ?? auto.labelColor,
  };
}
