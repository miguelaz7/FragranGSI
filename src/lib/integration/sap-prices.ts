import "server-only";
import { withLog } from "./log";
import { parseODataDate, sapConfig, sapGet, sapToday } from "./sap";

// Leitura do preço de venda (condição PR00, tabela 304) no SAP (OData). Criar e alterar
// preços faz-se pelo Fiori, na app Manage Prices - Sales (RPA, src/lib/rpa/preco.mjs e
// alterar-preco.mjs): nesta versão a app não escreve no SAP por API.
// O PR00 é o preço SEM IVA (lib/vat.ts).

type PriceRecord = {
  ConditionRecord: string;
  ConditionRateValue: string;
  ConditionValidityStartDate: string;
  ConditionValidityEndDate: string;
  IsActiveEntity: boolean;
};

/**
 * PR00 ativo e válido hoje: nº do registo (o robô filtra por ele no Fiori) e valor sem IVA.
 * Um preço novo fecha o anterior na véspera, por isso pode haver vários registos ativos.
 * null se ainda não houver preço.
 */
export async function getSapPriceRecord(sapProduct: string, reference: string) {
  const { salesOrg, channel } = sapConfig();
  return withLog({ system: "SAP", operation: "GET C_SlsPricingConditionRecordTP (PR00)", reference }, async () => {
    const { results } = await sapGet<{ results: PriceRecord[] }>("SD_PRICING_CONDITIONRECORD_SRV", "C_SlsPricingConditionRecordTP", {
      // Filtrar pela chave da tabela 304 é rápido (~1,5 s). NÃO filtrar por IsActiveEntity
      // no pedido (dá timeout): os rascunhos ignoram-se aqui
      $filter:
        `ConditionTable eq '304' and ConditionType eq 'PR00' and SalesOrganization eq '${salesOrg}'` +
        ` and DistributionChannel eq '${channel}' and Material eq '${sapProduct}'`,
      $top: "10",
    });
    const now = sapToday(); // dia de hoje no SAP (as validades são datas, sem hora)
    const valid = results.find(
      (r) => r.IsActiveEntity === true && parseODataDate(r.ConditionValidityStartDate) <= now && parseODataDate(r.ConditionValidityEndDate) >= now,
    );
    return valid ? { registo: valid.ConditionRecord, valor: Number(valid.ConditionRateValue) } : null;
  });
}
