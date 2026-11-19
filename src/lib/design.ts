// Cores e formas do visual da loja (DESIGN.md), calculadas a partir dos dados
// reais do perfume. Só apresentação: nada aqui fala com o SAP nem com o Moloni.

import type { StockStatus } from "@/lib/catalog";

export type FamilyKey = "amadeirado" | "floral" | "oriental" | "citrico" | "aquatico" | "verde" | "gourmand";

// As classes têm de estar escritas por extenso para o Tailwind as encontrar
export const FAMILY_STYLES: Record<FamilyKey, { label: string; strong: string; tint: string; tintClass: string; notes: string }> = {
  amadeirado: { label: "Amadeirado", strong: "#2F6B4F", tint: "#E3EBD3", tintClass: "bg-amadeirado-tint", notes: "Cedro, vetiver, sândalo" },
  floral: { label: "Floral", strong: "#FF4F9A", tint: "#FFD6E7", tintClass: "bg-floral-tint", notes: "Rosa, íris, jasmim" },
  oriental: { label: "Oriental", strong: "#FF7A1A", tint: "#FFE0C7", tintClass: "bg-oriental-tint", notes: "Âmbar, baunilha, especiarias" },
  citrico: { label: "Cítrico", strong: "#FFC300", tint: "#FFF3B0", tintClass: "bg-citrico-tint", notes: "Bergamota, néroli, toranja" },
  aquatico: { label: "Aquático", strong: "#2BB3F0", tint: "#D3F0FF", tintClass: "bg-aquatico-tint", notes: "Sal marinho, algas, ozono" },
  verde: { label: "Verde", strong: "#3E9B5F", tint: "#D9F5E3", tintClass: "bg-verde-tint", notes: "Figo, folhas, chá verde" },
  gourmand: { label: "Gourmand", strong: "#8C5BFF", tint: "#E9DDFF", tintClass: "bg-gourmand-tint", notes: "Baunilha, cacau, fava tonka" },
};

const strip = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** "Oriental amadeirado" → oriental (manda a primeira palavra, como nos mockups). */
export function familyKey(family: string | null | undefined): FamilyKey | null {
  if (!family) return null;
  const first = strip(family).split(/\s+/)[0];
  return first in FAMILY_STYLES ? (first as FamilyKey) : null;
}

/** Perfume sem ficha ou de família desconhecida: fundo névoa e frasco violeta. */
export function familyStyle(family: string | null | undefined) {
  const key = familyKey(family);
  return key ? FAMILY_STYLES[key] : { label: family ?? "", strong: "#5B2EFF", tint: "#F4F1FA", tintClass: "bg-nevoa", notes: "" };
}

// --- Frasco ---
export type BottleShape = "square" | "slim" | "round" | "tall" | "wide";
const SHAPES: BottleShape[] = ["square", "slim", "round", "tall", "wide"];
const CAPS = ["#16121D", "#E9C46A", "#16121D", "#CFC8D9"];

// Pequeno hash do código SAP: o mesmo perfume tem sempre o mesmo frasco
function hash(s: string) {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h;
}

/** Cor do líquido (família), forma e tampa do frasco de um perfume. */
export function bottleFor(sapProduct: string, family: string | null | undefined) {
  const h = hash(sapProduct);
  return { liquid: familyStyle(family).strong, shape: SHAPES[h % SHAPES.length], cap: CAPS[(h >> 3) % CAPS.length] };
}

/** "Bergamota, pimenta rosa" + … → "Bergamota · Âmbar · Cedro" (primeira nota de cada camada). */
export function shortNotes(info: { topNotes: string; heartNotes: string; baseNotes: string } | null | undefined) {
  if (!info) return "";
  return [info.topNotes, info.heartNotes, info.baseNotes]
    .map((n) => n.split(",")[0]?.trim())
    .filter(Boolean)
    .join(" · ");
}

// --- Estado do stock (badge do cartão) ---
export const STOCK_BADGE: Record<StockStatus, { label: string; className: string; dot: string }> = {
  ok: { label: "Em stock", className: "bg-white text-ink", dot: "bg-em-stock" },
  low: { label: "Últimas unidades", className: "bg-lima text-ink", dot: "bg-ink" },
  out: { label: "Esgotado", className: "bg-ink text-white", dot: "bg-muted-escuro" },
};

/** Largura e margens laterais das páginas da loja (1320px, como nos mockups). */
export const PAGE = "mx-auto w-full max-w-[1320px] px-[clamp(16px,3vw,40px)]";

// --- Seletor de "mood" do hero da página inicial ---
export type MoodKey = "intenso" | "fresco" | "floral" | "doce" | "amadeirado";

/** Cada mood pinta o hero e escolhe um perfume real destas famílias (por ordem de preferência). */
export const MOODS: { key: MoodKey; label: string; bg: string; fg: string; families: FamilyKey[]; sticker: string }[] = [
  { key: "intenso", label: "Intenso", bg: "#5B2EFF", fg: "#FFFFFF", families: ["oriental", "amadeirado", "gourmand"], sticker: "Marca presença" },
  { key: "fresco", label: "Fresco", bg: "#2BB3F0", fg: "#16121D", families: ["citrico", "aquatico", "verde"], sticker: "Leve o dia todo" },
  { key: "floral", label: "Floral", bg: "#FF4F9A", fg: "#16121D", families: ["floral"], sticker: "Cheira a primavera" },
  { key: "doce", label: "Doce", bg: "#FF7A1A", fg: "#16121D", families: ["gourmand", "oriental"], sticker: "Doce sem enjoar" },
  { key: "amadeirado", label: "Amadeirado", bg: "#2F6B4F", fg: "#FFFFFF", families: ["amadeirado"], sticker: "Clássico da casa" },
];

/** Primeiro perfume em stock da família preferida (os "em destaque" primeiro). */
export function pickByFamilies<T extends { stockStatus: StockStatus; info: { family: string; featured: boolean } | null }>(
  products: T[],
  families: FamilyKey[],
): T | null {
  const available = products.filter((p) => p.stockStatus !== "out" && p.info);
  for (const fam of families) {
    const matches = available.filter((p) => familyKey(p.info!.family) === fam);
    const pick = matches.find((p) => p.info!.featured) ?? matches[0];
    if (pick) return pick;
  }
  return null;
}

// --- Perfil do perfume (página de produto) ---
// A ficha não tem estes campos. Intensidade e duração seguem a concentração;
// o resto é uma estimativa pela família.
// TODO: valores de exemplo; passar para a ficha do produto (ProductInfo) se o grupo quiser dados reais
const BY_CONCENTRATION: Record<string, { intensidade: number; duracao: number }> = {
  Extrait: { intensidade: 5, duracao: 5 },
  "Eau de Parfum": { intensidade: 4, duracao: 4 },
  "Eau de Toilette": { intensidade: 3, duracao: 2 },
};
const BY_FAMILY: Record<FamilyKey, { projecao: number; docura: number; ideal: string[] }> = {
  oriental: { projecao: 4, docura: 4, ideal: ["Noite", "Outono e inverno", "Ocasiões especiais"] },
  gourmand: { projecao: 3, docura: 5, ideal: ["Noite", "Outono e inverno", "Encontros"] },
  amadeirado: { projecao: 3, docura: 2, ideal: ["Dia a dia", "Outono e inverno", "Trabalho"] },
  floral: { projecao: 3, docura: 3, ideal: ["Dia", "Primavera", "Encontros"] },
  citrico: { projecao: 2, docura: 1, ideal: ["Manhã", "Verão", "Dia a dia"] },
  aquatico: { projecao: 2, docura: 1, ideal: ["Dia", "Verão", "Desporto"] },
  verde: { projecao: 2, docura: 1, ideal: ["Dia", "Primavera e verão", "Trabalho"] },
};

export function productProfile(info: { concentration: string; family: string }) {
  const c = BY_CONCENTRATION[info.concentration] ?? { intensidade: 3, duracao: 3 };
  const f = BY_FAMILY[familyKey(info.family) ?? "amadeirado"];
  return {
    meters: [
      { label: "Intensidade", value: c.intensidade },
      { label: "Duração", value: c.duracao },
      { label: "Projeção", value: f.projecao },
      { label: "Doçura", value: f.docura },
    ],
    ideal: f.ideal,
  };
}

/** Texto escuro ou branco por cima de uma cor (#RRGGBB)? */
export function isDark(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return 0.299 * r + 0.587 * g + 0.114 * b < 140;
}
