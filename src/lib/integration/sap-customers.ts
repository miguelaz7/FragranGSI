import "server-only";
import { sapGet } from "./sap";
import { withLog } from "./log";
// Mesma regra de nome próprio / apelido que o robô usa ao criar o parceiro
import { splitName } from "@/lib/rpa/cliente.mjs";

// Leituras de clientes (parceiros) no SAP, por OData. Criar e alterar clientes faz-se
// pelo Fiori, na app Manage Customer Master Data (RPA, src/lib/rpa/cliente.mjs): nesta
// versão a app não escreve no SAP por API.

const SERVICE = "MD_CUSTOMER_MASTER_SRV_01";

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
