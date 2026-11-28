import "server-only";
import { sapGet } from "./sap";
import { IntegrationError, withLog } from "./log";

// Leituras de clientes (parceiros) no SAP, por OData. Criar e alterar clientes faz-se
// pelo Fiori, na app Manage Customer Master Data (RPA, src/lib/rpa/cliente.mjs): nesta
// versão a app não escreve no SAP por API.

const SERVICE = "MD_CUSTOMER_MASTER_SRV_01";

/** O SAP exige apelido: a última palavra do nome é o apelido, o resto o nome próprio. */
export function splitName(name: string) {
  const words = name.trim().split(/\s+/);
  const lastName = words.pop()!;
  return { firstName: words.join(" "), lastName };
}

/** Devolve null em vez de erro se o SAP responder 404: aqui, "não existe" é uma resposta normal. */
async function orNullIfMissing<T>(call: () => Promise<T>): Promise<T | null> {
  try {
    return await call();
  } catch (err) {
    if (err instanceof IntegrationError && err.status === 404) return null;
    throw err;
  }
}

const quote = (value: string) => `'${value.replace(/'/g, "''")}'`; // em OData, ' escreve-se ''

/**
 * Parceiro ativo criado pelo nosso utilizador com este nome e ainda não ligado a outro
 * cliente da loja ("linked"); o mais recente, se houver vários. Serve para não criar um
 * duplicado quando o robô ativou o cliente mas a app não chegou a guardar o nº.
 */
export async function findOwnPartner(name: string, reference: string, linked: string[]) {
  return withLog({ system: "SAP", operation: "GET C_BusinessPartnerCustomer (procurar parceiro)", reference }, async () => {
    const { firstName, lastName } = splitName(name);
    const { results } = await sapGet<{ results: { BusinessPartner: string; FirstName: string }[] }>(SERVICE, "C_BusinessPartnerCustomer", {
      $filter: `LastName eq ${quote(lastName)} and CreatedByUser eq ${quote(process.env.SAP_USER ?? "")} and IsActiveEntity eq true`,
      $orderby: "CreationDate desc",
      $top: "20",
    });
    return results.find((r) => r.FirstName === firstName && !linked.includes(r.BusinessPartner))?.BusinessPartner ?? null;
  });
}

export type DraftState = { state: "rascunho" } | { state: "ativo"; businessPartner: string } | { state: "removido" };

const draftKey = (draftUuid: string) =>
  `C_BusinessPartnerCustomer(BusinessPartner='',DraftUUID=guid'${draftUuid}',IsActiveEntity=false)`;

/**
 * Clientes antigos (de quando se criava por API) que ficaram em rascunho: vê se o
 * rascunho ainda existe ou se foi ativado no Fiori (aí procura o parceiro pelo nome,
 * porque o SAP não diz qual foi o nº atribuído).
 */
export async function checkCustomerDraft(draftUuid: string, name: string, reference: string, linked: string[]): Promise<DraftState> {
  const draft = await withLog({ system: "SAP", operation: "GET estado do rascunho", reference }, () =>
    orNullIfMissing(() => sapGet(SERVICE, draftKey(draftUuid))),
  );
  if (draft) return { state: "rascunho" };
  const businessPartner = await findOwnPartner(name, reference, linked);
  return businessPartner ? { state: "ativo", businessPartner } : { state: "removido" };
}
