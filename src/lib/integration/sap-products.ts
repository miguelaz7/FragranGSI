import "server-only";
import { withLog } from "./log";
import { sapGet } from "./sap";

// Leitura de materiais no SAP (OData). Criar materiais faz-se pelo Fiori (RPA,
// src/lib/rpa/material.mjs): nesta versão a app não escreve no SAP por API.

/** Existe em algum centro? Evita tentar criar um código que já está no SAP. */
export async function sapMaterialExists(sapProduct: string, reference: string) {
  return withLog({ system: "SAP", operation: "GET UI_PRODUCTLIST (material)", reference }, async () => {
    const { results } = await sapGet<{ results: unknown[] }>("UI_PRODUCTLIST", "ProductList", {
      $filter: `Product eq '${sapProduct}'`,
      $top: "1",
    });
    return results.length > 0;
  });
}
