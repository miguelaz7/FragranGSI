import "server-only";
import { revalidateTag } from "next/cache";
import { withLog } from "@/lib/integration/log";
import { sapConfig, sapGet } from "@/lib/integration/sap";
import { sapMaterialExists } from "@/lib/integration/sap-products";
import { getSapStock } from "@/lib/integration/sap-stock";
import { criarMaterial } from "@/lib/rpa/material.mjs";
import { criarPreco } from "@/lib/rpa/preco.mjs";
import { entradaStock } from "@/lib/rpa/stock.mjs";

// Novo produto por RPA (SAP_ESCRITA=rpa no .env): em vez das escritas OData, um browser
// (Playwright) faz no Fiori os mesmos cliques que faríamos à mão, com o nosso utilizador.
// Corre em segundo plano depois de gravar a ficha (after() em saveProduct) e demora minutos;
// cada passo fica no monitor de integração. As leituras continuam por OData (são permitidas).

export function rpaEnabled() {
  return process.env.SAP_ESCRITA === "rpa";
}

type NewProduct = { sapProduct: string; name: string; price?: number | null; stock?: number };

// Um browser de cada vez: dois produtos criados seguidos esperam um pelo outro
let queue: Promise<unknown> = Promise.resolve();

export function createProductViaRpa(product: NewProduct) {
  const run = queue.then(() => runRpa(product));
  queue = run.catch(() => {});
  return run;
}

async function runRpa({ sapProduct, name, price, stock = 0 }: NewProduct) {
  const reference = `Produto ${sapProduct}`;
  // "Tentar novamente" repete o fluxo todo; cada passo vê primeiro se já está feito no SAP
  const retry = { action: "produto-sap-rpa", payload: { sapProduct, name, price, stock } satisfies NewProduct };
  const step = <T>(operation: string, call: () => Promise<T>) =>
    withLog({ system: "SAP", operation: `RPA Fiori: ${operation}`, reference, retry }, call);

  if (!(await sapMaterialExists(sapProduct, reference))) {
    await step("criar material (Manage Product Master)", () => criarMaterial({ codigo: sapProduct, nome: name }));
  }

  // O preço e o stock não dependem um do outro: dois browsers em paralelo
  await Promise.allSettled([
    price && !(await hasSapPrice(sapProduct, reference))
      ? step("criar preço PR00 (Manage Prices - Sales)", () => criarPreco({ codigo: sapProduct, preco: price }))
      : null,
    // Só a entrada inicial: se o SAP já tem stock, não lança outra vez (evita duplicar)
    stock > 0 && (await getSapStock(sapProduct, reference)) === 0
      ? step("entrada de stock 561 (Manage Stock)", () => entradaStock({ codigo: sapProduct, qtd: stock }))
      : null,
  ]);

  // Corre fora de uma Server Action (after): invalida a cache com revalidateTag.
  // A loja lê do SAP, por isso o perfume aparece logo que tenha ficha e preço.
  revalidateTag("catalogo", { expire: 0 });
}

/** Já existe um PR00 ativo para o material? (leitura OData, ~1,5 s) */
async function hasSapPrice(sapProduct: string, reference: string) {
  const { salesOrg, channel } = sapConfig();
  return withLog({ system: "SAP", operation: "GET C_SlsPricingConditionRecordTP (PR00)", reference }, async () => {
    const { results } = await sapGet<{ results: { IsActiveEntity: boolean }[] }>(
      "SD_PRICING_CONDITIONRECORD_SRV",
      "C_SlsPricingConditionRecordTP",
      {
        $filter:
          `ConditionTable eq '304' and ConditionType eq 'PR00' and SalesOrganization eq '${salesOrg}'` +
          ` and DistributionChannel eq '${channel}' and Material eq '${sapProduct}'`,
        $top: "10",
      },
    );
    // Não filtrar IsActiveEntity no pedido (dá timeout): filtra-se aqui
    return results.some((r) => r.IsActiveEntity === true);
  });
}

// "Tentar novamente" no monitor de integração
export async function retryProductRpa(payload: unknown) {
  await createProductViaRpa(payload as NewProduct);
}
