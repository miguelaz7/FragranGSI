import "server-only";
import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { getCatalog, type AdminProduct } from "@/lib/catalog";
import { geminiJson } from "@/lib/integration/gemini";
import { sapToday } from "@/lib/integration/sap";

// «Analisar a loja» (Analista IA → decisões). Três passos, com papéis separados:
// 1. O SERVIDOR calcula os números de cada perfume (vendas, ritmo, dias de stock, promoção,
//    destaque). A IA nunca calcula nem inventa números.
// 2. O GEMINI lê esses números e escolhe ações de uma lista fixa (promoção, terminar promoção,
//    entrada de stock, destacar, tirar destaque), com o motivo. Resposta em JSON com esquema.
// 3. O SERVIDOR valida cada sugestão (o perfume existe? a % é razoável? já está assim?) e
//    guarda as válidas. Nada vai para o SAP sem uma pessoa carregar em «Aplicar».
// Depois de aplicada, mede-se o efeito (vendas por dia antes e depois), e esse histórico volta
// a ser enviado à IA na análise seguinte.

const DAY = 24 * 60 * 60 * 1000;
const round1 = (n: number) => Math.round(n * 10) / 10;

export const SUGGESTION_KINDS = ["promocao", "terminar_promocao", "stock", "destacar", "tirar_destaque"] as const;
export type SuggestionKind = (typeof SUGGESTION_KINDS)[number];

export const KIND_LABEL: Record<SuggestionKind, string> = {
  promocao: "Promoção",
  terminar_promocao: "Terminar promoção",
  stock: "Entrada de stock",
  destacar: "Destacar na loja",
  tirar_destaque: "Tirar destaque",
};

// Limites que o servidor impõe às sugestões (e ao que se escreve antes de aplicar)
export const LIMITS = { pctMin: 5, pctMax: 50, promoMaxDays: 30, stockMax: 500 };
const MAX_SUGGESTIONS = 6;

/** Números de um perfume, calculados no servidor. São o que a IA vê e o que os cartões mostram. */
export type PerfumeMetrics = {
  codigo: string;
  nome: string;
  familia: string | null;
  precoComIva: number | null; // preço atual na loja (com desconto, se houver)
  precoSemDesconto: number | null;
  promocao: { pct: number; ate: string | null } | null;
  destaque: boolean;
  stockSap: number;
  unidades7d: number;
  unidades7dAnteriores: number;
  variacaoPct: number | null; // 7 dias vs. 7 anteriores
  unidades30d: number;
  ritmoDiario: number; // unidades por dia (média de 14 dias)
  diasDeStock: number | null; // stock / ritmo; null = sem vendas recentes
  diasSemVender: number | null; // null = nunca vendeu (nos últimos 60 dias)
  emCarrinhos: number;
};

/** Vendas por perfume a partir das encomendas (reais e de demonstração) e do catálogo do SAP. */
export async function perfumeMetrics(now = new Date()): Promise<{ metrics: PerfumeMetrics[]; catalog: AdminProduct[]; demoOrders: number }> {
  const since = new Date(now.getTime() - 60 * DAY);
  const [catalog, orders, carts, demoOrders] = await Promise.all([
    getCatalog(),
    db.order.findMany({ where: { createdAt: { gte: since } }, select: { createdAt: true, items: { select: { sapProduct: true, quantity: true } } } }),
    db.cartItem.findMany({ select: { sapProduct: true, quantity: true } }),
    db.order.count({ where: { isDemo: true } }),
  ]);

  const t = now.getTime();
  const metrics = catalog
    .filter((p) => p.visible && p.info)
    .map((p): PerfumeMetrics => {
      let u7 = 0, uPrev7 = 0, u14 = 0, u30 = 0;
      let last: number | null = null;
      for (const o of orders) {
        const q = o.items.filter((i) => i.sapProduct === p.sapProduct).reduce((s, i) => s + i.quantity, 0);
        if (!q) continue;
        const age = t - o.createdAt.getTime();
        if (age < 7 * DAY) u7 += q;
        else if (age < 14 * DAY) uPrev7 += q;
        if (age < 14 * DAY) u14 += q;
        if (age < 30 * DAY) u30 += q;
        last = Math.max(last ?? 0, o.createdAt.getTime());
      }
      const rate = u14 / 14;
      return {
        codigo: p.sapProduct,
        nome: p.name,
        familia: p.info?.family ?? null,
        precoComIva: p.price,
        precoSemDesconto: p.listPrice ?? p.price,
        promocao: p.discount ? { pct: p.discount.pct, ate: p.discount.until } : null,
        destaque: p.info?.featured ?? false,
        stockSap: p.stock,
        unidades7d: u7,
        unidades7dAnteriores: uPrev7,
        variacaoPct: uPrev7 ? Math.round(((u7 - uPrev7) / uPrev7) * 100) : null,
        unidades30d: u30,
        ritmoDiario: round1(rate),
        diasDeStock: rate > 0 ? Math.floor(p.stock / rate) : null,
        diasSemVender: last === null ? null : Math.floor((t - last) / DAY),
        emCarrinhos: carts.filter((c) => c.sapProduct === p.sapProduct).reduce((s, c) => s + c.quantity, 0),
      };
    });
  return { metrics, catalog, demoOrders };
}

// --- Efeito das decisões aplicadas ---

export type Effect = { days: number; before: number; after: number; changePct: number | null } | null;

/**
 * Vendas por dia do perfume depois de aplicada a decisão, contra o mesmo nº de dias antes
 * (pelo menos 7). null enquanto não passou um dia inteiro.
 */
export async function measureEffect(sapProduct: string, appliedAt: Date, now = new Date()): Promise<Effect> {
  const afterMs = now.getTime() - appliedAt.getTime();
  if (afterMs < DAY) return null;
  const windowMs = Math.max(afterMs, 7 * DAY);
  const items = await db.orderItem.findMany({
    where: { sapProduct, order: { createdAt: { gte: new Date(appliedAt.getTime() - windowMs), lte: now } } },
    select: { quantity: true, order: { select: { createdAt: true } } },
  });
  let before = 0, after = 0;
  for (const i of items) {
    if (i.order.createdAt >= appliedAt) after += i.quantity;
    else before += i.quantity;
  }
  const perDayBefore = before / (windowMs / DAY);
  const perDayAfter = after / (afterMs / DAY);
  return {
    days: Math.floor(afterMs / DAY),
    before: round1(perDayBefore),
    after: round1(perDayAfter),
    changePct: perDayBefore > 0 ? Math.round(((perDayAfter - perDayBefore) / perDayBefore) * 100) : null,
  };
}

// --- Análise pelo Gemini ---

type RawSuggestion = { tipo: string; codigo: string; titulo: string; motivo: string; percentagem?: number; ateDia?: string; quantidade?: number };
type RawAnalysis = { resumo: string; sugestoes: RawSuggestion[] };

const SCHEMA = {
  type: "OBJECT",
  properties: {
    resumo: { type: "STRING", description: "2 a 3 frases sobre o estado da loja e, se houver, o efeito das decisões anteriores" },
    sugestoes: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          tipo: { type: "STRING", enum: [...SUGGESTION_KINDS] },
          codigo: { type: "STRING", description: "código SAP do perfume, ex.: PERF008-093" },
          titulo: { type: "STRING", description: "ação em poucas palavras, ex.: Promoção de 15% na Brisa Salgada" },
          motivo: { type: "STRING", description: "1 a 2 frases com os números em que te baseias" },
          percentagem: { type: "INTEGER", description: "só promocao: desconto em %" },
          ateDia: { type: "STRING", description: "só promocao: último dia, AAAA-MM-DD" },
          quantidade: { type: "INTEGER", description: "só stock: unidades a dar entrada" },
        },
        required: ["tipo", "codigo", "titulo", "motivo"],
      },
    },
  },
  required: ["resumo", "sugestoes"],
};

const SYSTEM = `És o gestor de loja da fragranGSI, uma loja online de perfumes cujo ERP é o SAP S/4HANA.
Recebes números já calculados por perfume e propões decisões concretas, em português de Portugal.

Ações possíveis (campo "tipo"):
- "promocao": desconto em % até um dia. Para perfumes com stock parado ou vendas a cair. Entre ${LIMITS.pctMin}% e ${LIMITS.pctMax}%, até ${LIMITS.promoMaxDays} dias.
- "terminar_promocao": para um perfume em promoção que já vende bem ou tem pouco stock.
- "stock": entrada de stock. Quando os dias de stock (diasDeStock) são poucos (< 10) ou o stock é muito baixo e há procura; quantidade para cerca de 30 dias de vendas, no máximo ${LIMITS.stockMax}.
- "destacar": pôr na página inicial um perfume a crescer ou com muito stock e sem destaque.
- "tirar_destaque": um perfume em destaque sem vendas ou quase esgotado.

Regras:
- Usa APENAS os perfumes e números do JSON. Nunca inventes códigos, números ou datas.
- No máximo ${MAX_SUGGESTIONS} sugestões, as mais importantes primeiro. Se nada justificar ação, devolve a lista vazia.
- Não sugiras o que já está feito (promoção que já existe com a mesma %, destaque que já está ligado).
- Não repitas decisões aplicadas há poucos dias que ainda não tiveram tempo de resultar.
- Cada motivo cita os números (ex.: "3 un. nos últimos 7 dias contra 9 na semana anterior, 45 un. em stock").
- Se houver "decisoesAnteriores", comenta no resumo o efeito das que já têm resultado.
- Se "avisoDados" estiver preenchido, os números incluem dados de demonstração.`;

export type AnalysisResult = { batchId: string; summary: string; saved: number; discarded: string[] };

/** Corre a análise e guarda as sugestões válidas (as pendentes da análise anterior saem). */
export async function analyzeStore(now = new Date()): Promise<AnalysisResult> {
  const { metrics, demoOrders } = await perfumeMetrics(now);
  if (metrics.length === 0) throw new Error("Não há perfumes à venda para analisar.");

  const applied = await db.aiSuggestion.findMany({
    where: { status: "aplicada", appliedAt: { gte: new Date(now.getTime() - 30 * DAY) } },
    orderBy: { appliedAt: "desc" },
    take: 10,
  });
  const decisoesAnteriores = await Promise.all(
    applied.map(async (s) => ({
      tipo: s.kind,
      codigo: s.sapProduct,
      decisao: s.title,
      aplicadaHaDias: Math.floor((now.getTime() - s.appliedAt!.getTime()) / DAY),
      efeitoVendasPorDia: await measureEffect(s.sapProduct, s.appliedAt!, now),
    })),
  );

  const today = sapToday().toISOString().slice(0, 10);
  const data = {
    hoje: today,
    avisoDados: demoOrders > 0 ? `${demoOrders} encomendas são dados de demonstração (fictícios).` : null,
    perfumes: metrics,
    decisoesAnteriores,
  };
  const raw = await geminiJson<RawAnalysis>({ system: SYSTEM, prompt: JSON.stringify(data), schema: SCHEMA, reference: "Analista: analisar a loja" });

  const { valid, discarded } = validate(raw.sugestoes ?? [], metrics, today);
  const batchId = randomUUID();
  const byCode = new Map(metrics.map((m) => [m.codigo, m]));
  await db.$transaction([
    db.aiSuggestion.deleteMany({ where: { status: "pendente" } }),
    db.aiSuggestion.createMany({
      data: valid.map((s) => ({
        batchId,
        kind: s.kind,
        sapProduct: s.codigo,
        productName: byCode.get(s.codigo)!.nome,
        title: s.titulo.slice(0, 120),
        reason: s.motivo.slice(0, 500),
        params: s.params,
        metrics: byCode.get(s.codigo)!,
      })),
    }),
  ]);
  return { batchId, summary: (raw.resumo ?? "").slice(0, 800), saved: valid.length, discarded };
}

type Params = { pct?: number; until?: string; quantity?: number };

/** O servidor só aceita sugestões que fazem sentido com os dados reais. */
function validate(list: RawSuggestion[], metrics: PerfumeMetrics[], today: string) {
  const byCode = new Map(metrics.map((m) => [m.codigo, m]));
  const valid: { kind: SuggestionKind; codigo: string; titulo: string; motivo: string; params: Params }[] = [];
  const discarded: string[] = [];
  const seen = new Set<string>();

  for (const s of list) {
    const m = byCode.get(s.codigo);
    const kind = s.tipo as SuggestionKind;
    const why = (reason: string) => discarded.push(`${s.titulo || s.tipo} (${s.codigo}): ${reason}`);
    if (!m) { why("perfume desconhecido"); continue; }
    if (!SUGGESTION_KINDS.includes(kind)) { why("ação desconhecida"); continue; }
    if (seen.has(`${kind}:${m.codigo}`)) continue;

    const params: Params = {};
    const error = checkParams(kind, m, { pct: s.percentagem, until: s.ateDia, quantity: s.quantidade }, today, params);
    if (error) { why(error); continue; }
    seen.add(`${kind}:${m.codigo}`);
    valid.push({ kind, codigo: m.codigo, titulo: s.titulo, motivo: s.motivo, params });
    if (valid.length === MAX_SUGGESTIONS) break;
  }
  return { valid, discarded };
}

/**
 * Valida (e normaliza em `out`) os parâmetros de uma ação para um perfume. Usado na análise e
 * outra vez ao aplicar, porque a pessoa pode mudar a % ou a quantidade antes de carregar.
 * Devolve a razão da recusa, ou null.
 */
export function checkParams(kind: SuggestionKind, m: Pick<PerfumeMetrics, "precoComIva" | "promocao" | "destaque">, input: Params, today: string, out: Params = {}): string | null {
  switch (kind) {
    case "promocao": {
      if (m.precoComIva === null) return "não tem preço";
      const pct = Number(input.pct);
      if (!(Number.isInteger(pct) && pct >= LIMITS.pctMin && pct <= LIMITS.pctMax)) return `a % tem de estar entre ${LIMITS.pctMin} e ${LIMITS.pctMax}`;
      if (m.promocao?.pct === pct) return "já tem esta promoção";
      const max = new Date(Date.parse(today) + LIMITS.promoMaxDays * DAY).toISOString().slice(0, 10);
      const until = input.until && /^\d{4}-\d{2}-\d{2}$/.test(input.until) ? input.until : new Date(Date.parse(today) + 7 * DAY).toISOString().slice(0, 10);
      if (until < today) return "a data de fim já passou";
      if (until > max) return `a promoção dura no máximo ${LIMITS.promoMaxDays} dias`;
      Object.assign(out, { pct, until });
      return null;
    }
    case "terminar_promocao":
      return m.promocao ? null : "não está em promoção";
    case "stock": {
      const q = Number(input.quantity);
      if (!(Number.isInteger(q) && q >= 1 && q <= LIMITS.stockMax)) return `a quantidade tem de estar entre 1 e ${LIMITS.stockMax}`;
      out.quantity = q;
      return null;
    }
    case "destacar":
      return m.destaque ? "já está em destaque" : null;
    case "tirar_destaque":
      return m.destaque ? null : "não está em destaque";
  }
}
