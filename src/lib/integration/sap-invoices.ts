import "server-only";
import { withLog } from "./log";
import { parseODataDate, sapGet } from "./sap";

// Leitura de uma fatura do SAP (OData, só GET), no serviço da app Fiori "Manage Billing
// Documents". Serve para mostrar a fatura na loja e no backoffice. (O PDF oficial do SAP
// sai em SAPWIN para o robô; ver CLAUDE.md → Vendas.)

const SERVICE = "SD_CUSTOMER_INVOICES_MANAGE";

type Header = {
  BillingDocument: string;
  BillingDocumentDate: string;
  SoldToParty: string;
  PurchaseOrderByCustomer: string;
  AccountingDocument: string;
  AccountingTransferStatus: string;
  IncotermsClassification: string;
  IncotermsLocation1: string;
  CustomerPaymentTerms: string;
  TotalNetAmount: string;
  TaxAmount: string;
  TotalGrossAmount: string;
  TransactionCurrency: string;
  CompanyCode: string;
};
type Item = {
  BillingDocumentItem: string;
  Material: string;
  BillingDocumentItemText: string;
  BillingQuantity: string;
  BillingQuantityUnit: string;
  NetAmount: string;
  TaxAmount: string;
  ReferenceSDDocument: string;
  SalesDocument: string;
};

export type SapInvoice = Awaited<ReturnType<typeof getSapInvoice>>;

/** Fatura `billingDocument` com as linhas. null se não existir. */
export async function getSapInvoice(billingDocument: string) {
  return withLog({ system: "SAP", operation: "GET C_BillingDocument_F0797 (fatura)", reference: `Fatura ${billingDocument}` }, async () => {
    const [{ results: headers }, { results: items }] = await Promise.all([
      sapGet<{ results: Header[] }>(SERVICE, "C_BillingDocument_F0797", { $filter: `BillingDocument eq '${billingDocument}'`, $top: "1" }),
      sapGet<{ results: Item[] }>(SERVICE, "C_BillingDocumentItem_F0797", { $filter: `BillingDocument eq '${billingDocument}'`, $top: "100" }),
    ]);
    const h = headers[0];
    if (!h) return null;
    return {
      number: h.BillingDocument,
      date: parseODataDate(h.BillingDocumentDate),
      customer: h.SoldToParty,
      reference: h.PurchaseOrderByCustomer,
      accountingDocument: h.AccountingDocument,
      posted: h.AccountingTransferStatus === "C",
      incoterms: [h.IncotermsClassification, h.IncotermsLocation1].filter(Boolean).join(" "),
      paymentTerms: h.CustomerPaymentTerms,
      net: Number(h.TotalNetAmount),
      tax: Number(h.TaxAmount),
      gross: Number(h.TotalGrossAmount),
      currency: h.TransactionCurrency,
      companyCode: h.CompanyCode,
      items: items
        .sort((a, b) => a.BillingDocumentItem.localeCompare(b.BillingDocumentItem))
        .map((i) => ({
          item: i.BillingDocumentItem,
          material: i.Material,
          text: i.BillingDocumentItemText,
          quantity: Number(i.BillingQuantity),
          unit: i.BillingQuantityUnit,
          tax: Number(i.TaxAmount),
          delivery: i.ReferenceSDDocument,
          salesOrder: i.SalesDocument,
        })),
    };
  });
}

export type SapInvoiceSummary = Awaited<ReturnType<typeof listSapInvoices>>[number];

/**
 * Faturas da loja no SAP (aba Faturas do backoffice): as criadas pelo nosso utilizador com a
 * referência do cliente "LOJA-<id>" que o robô põe na encomenda de venda. Só o cabeçalho.
 */
export async function listSapInvoices() {
  const user = process.env.SAP_USER ?? "";
  return withLog({ system: "SAP", operation: "GET C_BillingDocument_F0797 (lista de faturas)", reference: "Faturas da loja" }, async () => {
    const { results } = await sapGet<{ results: (Header & { BillingDocumentIsCancelled: boolean })[] }>(SERVICE, "C_BillingDocument_F0797", {
      $filter: `CreatedByUser eq '${user}' and startswith(PurchaseOrderByCustomer,'LOJA-')`,
      $top: "500",
    });
    return results.map((h) => ({
      number: h.BillingDocument,
      date: parseODataDate(h.BillingDocumentDate),
      customer: h.SoldToParty,
      orderId: Number(h.PurchaseOrderByCustomer.replace("LOJA-", "")) || null,
      accountingDocument: h.AccountingDocument,
      posted: h.AccountingTransferStatus === "C",
      cancelled: h.BillingDocumentIsCancelled === true,
      net: Number(h.TotalNetAmount),
      tax: Number(h.TaxAmount),
      gross: Number(h.TotalGrossAmount),
    }));
  });
}
