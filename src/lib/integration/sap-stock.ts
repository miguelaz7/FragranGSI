import "server-only";
import { withLog } from "./log";
import { sapConfig, sapGet } from "./sap";

// Leitura do stock no SAP (OData). As entradas de stock fazem-se pelo Fiori, na app
// Manage Stock (RPA, src/lib/rpa/stock.mjs): nesta versão a app não escreve no SAP por API.

/** Stock de utilização livre de um material no SAP, lido agora (sem cache). */
export async function getSapStock(sapProduct: string, reference: string) {
  const { plant } = sapConfig();
  return withLog({ system: "SAP", operation: "GET C_STOCKQUANTITYVALUEBYTYPE", reference }, async () => {
    const { results } = await sapGet<{ results: { InventoryStockType: string; MatlWrhsStkQtyInMatlBaseUnit: string }[] }>(
      "C_STOCKQUANTITYVALUEBYTYPE_CDS",
      "C_STOCKQUANTITYVALUEBYTYPE",
      { $filter: `Plant eq '${plant}' and Material eq '${sapProduct}'` },
    );
    return results
      .filter((r) => r.InventoryStockType === "01")
      .reduce((sum, r) => sum + Number(r.MatlWrhsStkQtyInMatlBaseUnit), 0);
  });
}
