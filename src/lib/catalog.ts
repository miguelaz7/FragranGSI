import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/lib/db";
import { parseODataDate, sapConfig, sapGet, sapToday } from "@/lib/integration/sap";
import { withLog } from "@/lib/integration/log";
import { grossFromNet } from "@/lib/vat";
import type { ProductInfo } from "@/generated/prisma/client";

// O SAP é a única fonte dos produtos, dos preços (PR00) e do stock (desde 28/11 a app
// já não usa o Moloni). Dois catálogos, os dois lidos do SAP + ficha local:
// - Backoffice (getCatalog): todos os materiais do grupo.
// - Loja (getStoreCatalog): só os perfumes com ficha, visíveis e com preço.
// Pendente: as vendas ainda não descontam stock no SAP (não há saídas de mercadoria
// para o nosso utilizador), por isso o stock mostrado é o do SAP sem as vendas.

export type StockStatus = "ok" | "low" | "out";

export type CatalogProduct = {
  sapProduct: string;
  name: string;
  price: number | null; // preço de venda COM IVA (PR00 do SAP × 1,19); null se não houver preço válido
  currency: string;
  stock: number; // stock de utilização livre no SAP (ainda sem descontar as vendas)
  stockStatus: StockStatus;
  visible: boolean; // false = escondido da loja pelo backoffice
  info: Omit<ProductInfo, "sapProduct"> | null;
};

/** Produto do backoffice. `sapStock` = `stock` (os dois vêm do SAP); `netPrice` = PR00 sem IVA. */
export type AdminProduct = CatalogProduct & { sapStock: number; netPrice: number | null };

const LOW_STOCK = 5; // a partir daqui mostra "Últimas unidades"

// --- Formato das respostas do SAP (só os campos que usamos) ---
type SapProduct = { Product: string; ProductDescription: string; Plant: string };
type SapStock = { Material: string; InventoryStockType: string; MatlWrhsStkQtyInMatlBaseUnit: string };
type SapPrice = {
  Material: string;
  ConditionRateValue: string;
  ConditionRateValueUnit: string;
  ConditionValidityStartDate: string; // "/Date(1775779200000)/"
  ConditionValidityEndDate: string;
  IsActiveEntity: boolean;
};

const UNRESTRICTED_STOCK = "01"; // tipo de stock "utilização livre"

const stockStatus = (qty: number): StockStatus => (qty <= 0 ? "out" : qty <= LOW_STOCK ? "low" : "ok");

// Se uma leitura falhar, o backoffice pode repetir a sincronização do catálogo
// ("Tentar novamente" no monitor de integração)
const SYNC_RETRY = { action: "sync-catalogo", payload: {} };

async function fetchSapProducts() {
  const { prefix, plant } = sapConfig();
  return withLog({ system: "SAP", operation: "GET UI_PRODUCTLIST/ProductList", reference: "Catálogo", retry: SYNC_RETRY }, () =>
    sapGet<{ results: SapProduct[] }>("UI_PRODUCTLIST", "ProductList", {
      $filter: `Plant eq '${plant}' and startswith(Product,'${prefix}')`,
      $top: "500",
    }),
  );
}

async function fetchSapStock() {
  const { prefix, plant } = sapConfig();
  return withLog({ system: "SAP", operation: "GET C_STOCKQUANTITYVALUEBYTYPE", reference: "Stock", retry: SYNC_RETRY }, () =>
    sapGet<{ results: SapStock[] }>("C_STOCKQUANTITYVALUEBYTYPE_CDS", "C_STOCKQUANTITYVALUEBYTYPE", {
      // O serviço de stock exige sempre o filtro Plant
      $filter: `Plant eq '${plant}' and startswith(Material,'${prefix}')`,
      $top: "1000",
    }),
  );
}

async function fetchSapPrices() {
  const { prefix, salesOrg, channel } = sapConfig();
  return withLog({ system: "SAP", operation: "GET C_SlsPricingConditionRecordTP (PR00)", reference: "Preços", retry: SYNC_RETRY }, () =>
    sapGet<{ results: SapPrice[] }>("SD_PRICING_CONDITIONRECORD_SRV", "C_SlsPricingConditionRecordTP", {
      // Filtrar pela chave da tabela 304 é rápido (~1,5 s). NÃO filtrar por
      // IsActiveEntity: torna o pedido muito lento (>2 min). Os rascunhos
      // são ignorados mais abaixo, no código.
      $filter:
        `ConditionTable eq '304' and ConditionType eq 'PR00' and SalesOrganization eq '${salesOrg}'` +
        ` and DistributionChannel eq '${channel}' and startswith(Material,'${prefix}')`,
      $top: "1000",
    }),
  );
}

/**
 * Lê o catálogo do backoffice. Guardado em cache durante cerca de 1 minuto
 * ("minutes"), para não repetir os pedidos em cada visita; o stock tem de voltar
 * a ser lido ao vivo no checkout. A tag "catalogo" permite ao backoffice forçar
 * uma nova leitura.
 */
export async function getCatalog(): Promise<AdminProduct[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("catalogo");

  // Os pedidos são independentes: correm em paralelo
  const [products, stock, prices, infos] = await Promise.all([
    fetchSapProducts(),
    fetchSapStock(),
    fetchSapPrices(),
    db.productInfo.findMany(),
  ]);

  // Stock livre por material (pode haver várias linhas: uma por depósito)
  const stockBy = new Map<string, number>();
  for (const s of stock.results) {
    if (s.InventoryStockType !== UNRESTRICTED_STOCK) continue;
    stockBy.set(s.Material, (stockBy.get(s.Material) ?? 0) + Number(s.MatlWrhsStkQtyInMatlBaseUnit));
  }

  // Preço ativo e válido hoje, por material
  const now = sapToday(); // dia de hoje no SAP (as validades são datas, sem hora)
  const priceBy = new Map<string, { value: number; currency: string }>();
  for (const p of prices.results) {
    if (!p.IsActiveEntity) continue;
    if (parseODataDate(p.ConditionValidityStartDate) > now || parseODataDate(p.ConditionValidityEndDate) < now) continue;
    priceBy.set(p.Material, { value: Number(p.ConditionRateValue), currency: p.ConditionRateValueUnit });
  }

  const infoBy = new Map(infos.map(({ sapProduct, ...info }) => [sapProduct, info]));

  return products.results
    .map((p) => {
      const qty = stockBy.get(p.Product) ?? 0;
      const price = priceBy.get(p.Product);
      return {
        sapProduct: p.Product,
        name: p.ProductDescription || p.Product,
        // O PR00 é o preço sem IVA; a loja mostra-o com o IVA que o SAP vai faturar (lib/vat.ts)
        price: price ? grossFromNet(price.value) : null,
        netPrice: price?.value ?? null,
        currency: price?.currency ?? "EUR",
        stock: qty,
        sapStock: qty,
        stockStatus: stockStatus(qty),
        visible: infoBy.get(p.Product)?.visible ?? true,
        info: infoBy.get(p.Product) ?? null,
      } satisfies AdminProduct;
    })
    .sort((a, b) => a.name.localeCompare(b.name, "pt"));
}

/**
 * Catálogo que o cliente vê: o do backoffice (SAP + ficha local, com a mesma cache),
 * só com os perfumes visíveis, com ficha e com preço; os esgotados continuam, porque
 * já estão configurados. Se o SAP falhar, a loja fica sem catálogo até voltar.
 */
export async function getStoreCatalog(): Promise<CatalogProduct[]> {
  return (await getCatalog()).filter((p) => p.info && p.visible && p.price != null && p.price > 0);
}

/** A ficha da loja tem todos os campos preenchidos? */
export function isInfoComplete(info: CatalogProduct["info"]) {
  return !!info && [info.family, info.gender, info.concentration, info.topNotes, info.heartNotes, info.baseNotes, info.description]
    .every((v) => v.trim() !== "") && info.sizeMl > 0;
}

export const stockLabel: Record<StockStatus, string> = {
  ok: "Em stock",
  low: "Últimas unidades",
  out: "Esgotado",
};

/**
 * Código sugerido para um produto novo: o maior número já usado + 1, com o mesmo
 * formato (ex.: PERF007-093 → PERF008-093). Conta os materiais do SAP e as fichas
 * locais (um material que o robô ainda não criou já tem ficha). Se o SAP falhar,
 * usa só as fichas. É só uma sugestão: o código pode ser alterado no formulário.
 */
export async function nextSapProductCode(): Promise<string> {
  const { prefix } = sapConfig();
  const [sap, infos] = await Promise.all([
    getCatalog().catch(() => [] as AdminProduct[]),
    db.productInfo.findMany({ select: { sapProduct: true } }),
  ]);
  const pattern = new RegExp(`^${prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(\\d+)(.*)$`);

  let best: { n: number; width: number; suffix: string } | null = null;
  for (const code of [...sap.map((p) => p.sapProduct), ...infos.map((i) => i.sapProduct)]) {
    const m = pattern.exec(code);
    if (m && (!best || Number(m[1]) > best.n)) best = { n: Number(m[1]), width: m[1].length, suffix: m[2] };
  }
  if (!best) return `${prefix}001`;
  return `${prefix}${String(best.n + 1).padStart(best.width, "0")}${best.suffix}`;
}
