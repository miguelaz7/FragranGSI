"use server";

import { after } from "next/server";
import { redirect } from "next/navigation";
import { refresh, updateTag } from "next/cache";
import { MAX_IDEAL, MAX_IDEAL_LENGTH, METERS, splitIdeal } from "@/lib/design";
import { MAX_BOTTLE_LABEL, isBottleShape, isHexColor } from "@/lib/bottle";
import { db } from "@/lib/db";
import { addStockViaRpa, changeDiscountViaRpa, changePriceViaRpa, createProductViaRpa } from "@/lib/rpa-products";
import { getSapPriceRecord } from "@/lib/integration/sap-prices";
import { sapToday } from "@/lib/integration/sap";
import { netFromGross } from "@/lib/vat";
import { CONCENTRATIONS, GENDERS } from "@/lib/product-options";

// Ações da aba Produtos. A ficha da loja fica na BD. O preço e as entradas de stock
// são gravados no SAP, de onde a loja lê (changePrice, addStock). Um produto novo cria
// também no SAP o material, o primeiro preço e o stock inicial (saveProduct, modo "novo").
// Todas as escritas no SAP são feitas pelo Fiori (RPA, src/lib/rpa-products.ts): demoram,
// por isso correm depois de responder (after) e o progresso fica no monitor de integração.

export type ProductFormState = { ok?: boolean; message: string; errors?: Record<string, string> } | null;

const text = (fd: FormData, name: string) => String(fd.get(name) ?? "").trim();
const meter = (fd: FormData, name: string) => (text(fd, name) ? Number(text(fd, name)) : null);

export async function saveProduct(_prev: ProductFormState, fd: FormData): Promise<ProductFormState> {
  const mode = text(fd, "mode"); // "novo" | "editar"
  const sapProduct = text(fd, "sapProduct").toUpperCase();
  const name = text(fd, "name"); // só no modo "novo": vai para a descrição do material no SAP
  // Só no modo "novo": primeiro preço (com IVA) e stock inicial, gravados no SAP
  const priceText = text(fd, "price").replace(",", ".");
  const price = priceText ? Number(Number(priceText).toFixed(2)) : null;
  const stockText = text(fd, "stock");
  const stock = stockText ? Number(stockText) : 0;
  const data = {
    family: text(fd, "family"),
    gender: text(fd, "gender"),
    concentration: text(fd, "concentration"),
    sizeMl: Number(text(fd, "sizeMl")),
    topNotes: text(fd, "topNotes"),
    heartNotes: text(fd, "heartNotes"),
    baseNotes: text(fd, "baseNotes"),
    description: text(fd, "description"),
    featured: fd.get("featured") === "on",
    visible: fd.get("visible") === "on",
    // Frasco: em automático o formulário não envia estes campos (ficam null)
    bottleLiquid: text(fd, "bottleLiquid") || null,
    bottleShape: text(fd, "bottleShape") || null,
    bottleCap: text(fd, "bottleCap") || null,
    bottleLabel: text(fd, "bottleLabel") || null,
    bottleLabelColor: text(fd, "bottleLabelColor") || null,
    // Perfil: em automático também não vem no formulário
    intensity: meter(fd, "intensity"),
    longevity: meter(fd, "longevity"),
    projection: meter(fd, "projection"),
    sweetness: meter(fd, "sweetness"),
    idealFor: splitIdeal(text(fd, "idealFor")).join(", ") || null,
  };

  // --- Validação ---
  const errors: Record<string, string> = {};
  const prefix = process.env.SAP_PRODUCT_PREFIX ?? "PERF";
  if (!/^[A-Z0-9-]{3,40}$/.test(sapProduct) || !sapProduct.startsWith(prefix)) {
    errors.sapProduct = `Código SAP inválido: tem de começar por ${prefix} (ex.: ${prefix}002-093).`;
  }
  if (mode === "novo" && (!name || name.length > 40)) errors.name = "Indica o nome do perfume (máx. 40 caracteres).";
  if (mode === "novo" && price !== null && !(price > 0 && price <= 9999.99)) errors.price = "Preço entre 0,01 € e 9 999,99 €.";
  if (mode === "novo" && !(Number.isInteger(stock) && stock >= 0 && stock <= MAX_STOCK_ENTRY)) errors.stock = `Quantidade inteira entre 0 e ${MAX_STOCK_ENTRY}.`;
  if (!data.family) errors.family = "Indica a família olfativa.";
  if (!GENDERS.some((g) => g.value === data.gender)) errors.gender = "Escolhe o género.";
  if (!CONCENTRATIONS.includes(data.concentration)) errors.concentration = "Escolhe a concentração.";
  if (!(Number.isInteger(data.sizeMl) && data.sizeMl > 0 && data.sizeMl <= 1000)) errors.sizeMl = "Tamanho em ml inválido.";
  for (const f of ["topNotes", "heartNotes", "baseNotes", "description"] as const) {
    if (!data[f]) errors[f] = "Campo obrigatório.";
  }
  const colors = [data.bottleLiquid, data.bottleCap, data.bottleLabelColor];
  if (colors.some((c) => c && !isHexColor(c)) || (data.bottleShape && !isBottleShape(data.bottleShape))) {
    errors.bottle = "Cor ou forma do frasco inválida.";
  } else if (data.bottleLabel && data.bottleLabel.length > MAX_BOTTLE_LABEL) {
    errors.bottle = `O texto da etiqueta pode ter até ${MAX_BOTTLE_LABEL} caracteres.`;
  }
  if (METERS.some(({ key }) => data[key] !== null && ![1, 2, 3, 4, 5].includes(data[key]))) {
    errors.profile = "Cada valor do perfil vai de 1 a 5.";
  }
  const ideal = splitIdeal(data.idealFor ?? "");
  if (ideal.length > MAX_IDEAL || ideal.some((t) => t.length > MAX_IDEAL_LENGTH)) {
    errors.profile = `Indica até ${MAX_IDEAL} ocasiões, cada uma com até ${MAX_IDEAL_LENGTH} caracteres.`;
  }
  if (Object.keys(errors).length > 0) return { ok: false, message: "Corrige os campos assinalados.", errors };

  if (mode === "novo" && (await db.productInfo.findUnique({ where: { sapProduct } }))) {
    return { ok: false, message: "Já existe uma ficha para este código.", errors: { sapProduct: "Código já usado." } };
  }

  await db.productInfo.upsert({
    where: { sapProduct },
    update: data,
    create: { sapProduct, ...data },
  });
  updateTag("catalogo"); // a loja passa a mostrar a ficha nova já no próximo pedido

  if (mode === "novo") {
    // A ficha fica guardada mesmo que o SAP falhe: o erro fica no monitor com "Tentar novamente"
    // O backoffice escreve o preço com IVA; o PR00 do SAP guarda-o sem IVA (lib/vat.ts)
    const netPrice = price === null ? null : netFromGross(price);
    after(() => createProductViaRpa({ sapProduct, name, price: netPrice, stock }).catch(() => {}));
    redirect(`/admin/produtos/${encodeURIComponent(sapProduct)}?criado=1`);
  }
  refresh();
  return { ok: true, message: "Ficha guardada." };
}

/** "Remover" da loja = esconder. O material continua no SAP. */
export async function setVisible(fd: FormData) {
  const sapProduct = text(fd, "sapProduct");
  const visible = fd.get("visible") === "1";
  await db.productInfo.update({ where: { sapProduct }, data: { visible } });
  updateTag("catalogo");
  refresh();
}

/** Liga/desliga o destaque na página inicial (botão ★ na lista de produtos). */
export async function setFeatured(fd: FormData) {
  const sapProduct = text(fd, "sapProduct");
  const featured = fd.get("featured") === "1";
  await db.productInfo.update({ where: { sapProduct }, data: { featured } });
  updateTag("catalogo");
  refresh();
}

const MAX_STOCK_ENTRY = 10000;

export type StockFormState = { ok: boolean; message: string } | null;

/** Entrada de stock: o robô lança-a no Manage Stock (movimento 561), em segundo plano. */
export async function addStock(_prev: StockFormState, fd: FormData): Promise<StockFormState> {
  const quantity = Number(text(fd, "quantity"));
  if (!(Number.isInteger(quantity) && quantity > 0 && quantity <= MAX_STOCK_ENTRY)) {
    return { ok: false, message: `Indica uma quantidade inteira entre 1 e ${MAX_STOCK_ENTRY}.` };
  }
  const sapProduct = text(fd, "sapProduct");
  after(() => addStockViaRpa(sapProduct, quantity).catch(() => {}));
  return { ok: true, message: `O robô está a lançar ${quantity} un. no SAP (cerca de 1 min). Acompanha no monitor de integração.` };
}

export type PriceFormState = { ok: boolean; message: string } | null;

/** Altera o preço de venda, com IVA. */
export async function changePrice(_prev: PriceFormState, fd: FormData): Promise<PriceFormState> {
  const price = Number(text(fd, "price").replace(",", "."));
  if (!(price > 0 && price <= 9999.99)) return { ok: false, message: "Indica um preço entre 0,01 € e 9 999,99 €." };

  const sapProduct = text(fd, "sapProduct");
  // O preço é escrito com IVA; o PR00 guarda-o sem IVA (lib/vat.ts). O robô cria o primeiro
  // PR00 ou altera o que existe no Manage Prices, em segundo plano
  const net = netFromGross(Number(price.toFixed(2)));
  after(() => changePriceViaRpa({ sapProduct, price: net }).catch(() => {}));
  return { ok: true, message: "O robô está a gravar o preço no SAP (cerca de 1 min). Acompanha no monitor de integração." };
}

export type DiscountFormState = { ok: boolean; message: string } | null;

/**
 * Promoção: desconto em % até uma data (ou sem fim). A K004 do SAP só aceita um valor por
 * unidade, por isso a % é convertida em EUR a partir do PR00 atual (10% de 52,10 = −5,21).
 * "Terminar" põe o desconto a 0. O robô grava no Manage Prices - Sales, em segundo plano.
 */
export async function changeDiscount(_prev: DiscountFormState, fd: FormData): Promise<DiscountFormState> {
  const sapProduct = text(fd, "sapProduct");
  if (fd.get("terminar") === "1") {
    after(() => changeDiscountViaRpa({ sapProduct, amount: 0, until: null }).catch(() => {}));
    return { ok: true, message: "O robô está a terminar a promoção no SAP (cerca de 1 min). Acompanha no monitor de integração." };
  }

  const pct = Number(text(fd, "pct").replace(",", "."));
  if (!(Number.isInteger(pct) && pct >= 1 && pct <= 90)) return { ok: false, message: "Indica uma percentagem inteira entre 1 e 90." };
  const until = text(fd, "until") || null;
  const today = sapToday().toISOString().slice(0, 10);
  if (until && (!/^\d{4}-\d{2}-\d{2}$/.test(until) || until < today)) return { ok: false, message: "A data de fim tem de ser hoje ou depois." };

  let pr00: Awaited<ReturnType<typeof getSapPriceRecord>>;
  try {
    pr00 = await getSapPriceRecord(sapProduct, `Desconto ${sapProduct}`);
  } catch {
    return { ok: false, message: "Não foi possível ler o preço no SAP. Tenta outra vez daqui a pouco." };
  }
  if (!pr00) return { ok: false, message: "Este perfume ainda não tem preço (PR00): cria o preço primeiro." };

  const amount = -Math.round(pr00.valor * pct) / 100; // EUR por unidade, sem IVA
  after(() => changeDiscountViaRpa({ sapProduct, amount, until }).catch(() => {}));
  return {
    ok: true,
    message: `O robô está a gravar o desconto de ${pct}% (${amount.toFixed(2).replace(".", ",")} € por unidade, sem IVA) no SAP (cerca de 1 min). Acompanha no monitor de integração.`,
  };
}
