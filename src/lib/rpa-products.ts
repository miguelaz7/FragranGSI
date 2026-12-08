import "server-only";
import { revalidateTag } from "next/cache";
import { withLog } from "@/lib/integration/log";
import { getSapDiscountRecord, getSapPriceRecord } from "@/lib/integration/sap-prices";
import { sapMaterialExists } from "@/lib/integration/sap-products";
import { getSapStock } from "@/lib/integration/sap-stock";
import { alterarPreco } from "@/lib/rpa/alterar-preco.mjs";
import { alterarDesconto, criarDesconto } from "@/lib/rpa/desconto.mjs";
import { criarMaterial } from "@/lib/rpa/material.mjs";
import { criarPreco } from "@/lib/rpa/preco.mjs";
import { entradaStock } from "@/lib/rpa/stock.mjs";
import { enqueueRpa as enqueue } from "@/lib/rpa-queue";

// Escritas de produtos no SAP, todas pelo Fiori (RPA): um browser (Playwright) faz os
// mesmos cliques que faríamos à mão, com o nosso utilizador. Nesta versão a app não
// escreve no SAP por API; as leituras (existe? que preço? que stock?) continuam por OData.
// Cada operação corre em segundo plano (after() nas Server Actions) e demora de 20 s a
// alguns minutos; cada passo fica no monitor de integração com "Tentar novamente".

// Fora de uma Server Action (corre no after()): invalida a cache com revalidateTag
const refreshCatalog = () => revalidateTag("catalogo", { expire: 0 });

const rpaStep = <T>(reference: string, retry: { action: string; payload: unknown }, operation: string, call: () => Promise<T>) =>
  withLog({ system: "SAP", operation: `RPA Fiori: ${operation}`, reference, retry }, call);

// --- Novo produto: material, preço e stock inicial ---

type NewProduct = { sapProduct: string; name: string; price?: number | null; stock?: number };

export function createProductViaRpa(product: NewProduct) {
  return enqueue(() => runNewProduct(product));
}

async function runNewProduct({ sapProduct, name, price, stock = 0 }: NewProduct) {
  const reference = `Produto ${sapProduct}`;
  // "Tentar novamente" repete o fluxo todo; cada passo vê primeiro se já está feito no SAP
  const retry = { action: "produto-sap-rpa", payload: { sapProduct, name, price, stock } satisfies NewProduct };
  const step = <T>(operation: string, call: () => Promise<T>) => rpaStep(reference, retry, operation, call);

  if (!(await sapMaterialExists(sapProduct, reference))) {
    await step("criar material (Manage Product Master)", () => criarMaterial({ codigo: sapProduct, nome: name }));
  }

  // O preço e o stock não dependem um do outro: dois browsers em paralelo. Esperam os
  // dois mesmo que um falhe; depois, se algum falhou, o erro segue (fica no monitor)
  const results = await Promise.allSettled([
    (async () => {
      if (price && !(await getSapPriceRecord(sapProduct, reference))) {
        await step("criar preço PR00 (Manage Prices - Sales)", () => criarPreco({ codigo: sapProduct, preco: price }));
      }
    })(),
    (async () => {
      // Só a entrada inicial: se o SAP já tem stock, não lança outra vez (evita duplicar)
      if (stock > 0 && (await getSapStock(sapProduct, reference)) === 0) {
        await step("entrada de stock 561 (Manage Stock)", () => entradaStock({ codigo: sapProduct, qtd: stock }));
      }
    })(),
  ]);
  refreshCatalog(); // a loja lê do SAP: o perfume aparece logo que tenha ficha e preço
  const failed = results.find((r) => r.status === "rejected");
  if (failed) throw failed.reason;
}

// --- Preço (ficha do produto): cria o primeiro PR00 ou altera o que existe ---

type PriceChange = { sapProduct: string; price: number };

export function changePriceViaRpa(change: PriceChange) {
  return enqueue(() => runPriceChange(change));
}

async function runPriceChange({ sapProduct, price }: PriceChange) {
  const reference = `Preço ${sapProduct}`;
  const retry = { action: "preco-sap-rpa", payload: { sapProduct, price } satisfies PriceChange };
  const current = await getSapPriceRecord(sapProduct, reference);
  if (current?.valor === price) return; // já está (ex.: "Tentar novamente" depois de um timeout)

  if (current) {
    await rpaStep(reference, retry, "alterar preço PR00 (Manage Prices - Sales)", () =>
      alterarPreco({ codigo: sapProduct, registo: current.registo, atual: current.valor, preco: price }),
    );
  } else {
    await rpaStep(reference, retry, "criar preço PR00 (Manage Prices - Sales)", () => criarPreco({ codigo: sapProduct, preco: price }));
  }
  refreshCatalog();
}

// --- Desconto / promoção (ficha do produto): condição K004 ---

/** `amount`: EUR por unidade, sem IVA, negativo (0 = terminar). `until`: último dia ou null (sem fim). */
type DiscountChange = { sapProduct: string; amount: number; until: string | null };

export function changeDiscountViaRpa(change: DiscountChange) {
  return enqueue(() => runDiscountChange(change));
}

async function runDiscountChange({ sapProduct, amount, until }: DiscountChange) {
  const reference = `Desconto ${sapProduct}`;
  const retry = { action: "desconto-sap-rpa", payload: { sapProduct, amount, until } satisfies DiscountChange };
  const current = await getSapDiscountRecord(sapProduct, reference);
  // Já está assim (ex.: "Tentar novamente" depois de um timeout)
  if (current && current.valor === amount && (amount === 0 || current.ate === until)) return;
  if (!current && amount === 0) return; // não há promoção para terminar

  if (current) {
    // Terminar = valor 0 (a data fica); alterar = novo valor e nova data de fim
    await rpaStep(reference, retry, amount === 0 ? "terminar desconto K004 (Manage Prices - Sales)" : "alterar desconto K004 (Manage Prices - Sales)", () =>
      alterarDesconto({ codigo: sapProduct, registo: current.registo, atual: current.valor, valor: amount, ate: amount === 0 ? undefined : until }),
    );
  } else {
    await rpaStep(reference, retry, "criar desconto K004 (Manage Prices - Sales)", () => criarDesconto({ codigo: sapProduct, valor: amount, ate: until }));
  }
  refreshCatalog();
}

// --- Entrada de stock (ficha do produto) ---

type StockEntry = { sapProduct: string; quantity: number; expected: number };

/** `expected` = stock do SAP antes + quantidade: o "Tentar novamente" vê se já entrou. */
export async function addStockViaRpa(sapProduct: string, quantity: number) {
  const before = await getSapStock(sapProduct, `Stock ${sapProduct}`);
  return enqueue(() => runStockEntry({ sapProduct, quantity, expected: before + quantity }));
}

async function runStockEntry({ sapProduct, quantity, expected }: StockEntry) {
  const reference = `Stock ${sapProduct}`;
  const retry = { action: "stock-sap-rpa", payload: { sapProduct, quantity, expected } satisfies StockEntry };
  // Um lançamento que deu erro depois do Post pode ter entrado na mesma: não duplica
  if ((await getSapStock(sapProduct, reference)) >= expected) return;
  await rpaStep(reference, retry, "entrada de stock 561 (Manage Stock)", () => entradaStock({ codigo: sapProduct, qtd: quantity }));
  refreshCatalog();
}

// --- "Tentar novamente" no monitor de integração ---

export async function retryProductRpa(payload: unknown) {
  await createProductViaRpa(payload as NewProduct);
}

export async function retryPriceRpa(payload: unknown) {
  await changePriceViaRpa(payload as PriceChange);
}

export async function retryDiscountRpa(payload: unknown) {
  await changeDiscountViaRpa(payload as DiscountChange);
}

export async function retryStockRpa(payload: unknown) {
  await enqueue(() => runStockEntry(payload as StockEntry));
}
