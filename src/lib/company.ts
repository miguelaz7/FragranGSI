// Dados da empresa (fictícia) que aparecem nos documentos da loja, como a fatura.
// Decididos pelo grupo a 06/12. O NIPC é inventado e tem o dígito de controlo errado de
// propósito, para não ser o de nenhuma empresa real.
// Fatura sem ATCUD nem QR code da AT e sem certificação do software: não tem validade fiscal.

export const COMPANY = {
  name: "fragranGSI, Lda.",
  address: "Universidade do Minho, Campus de Azurém",
  postalCode: "4800-058",
  city: "Guimarães",
  country: "Portugal",
  nipc: "536795431",
  shareCapital: 36000,
  registry: "Conservatória do Registo Comercial de Guimarães",
  email: "ola@fragrangsi.pt",
  site: "fragrangsi.pt",
} as const;

/** Nº da fatura-recibo a partir do nº do SAP: 90000245 de 2026 → "FR 2026/245". */
export function invoiceDocNumber(sapNumber: string, date: Date) {
  const seq = Number(sapNumber) - 90000000;
  return `FR ${date.getUTCFullYear()}/${seq > 0 ? seq : sapNumber}`;
}

/** "536795431" → "536 795 431" */
export const formatNif = (nif: string) => nif.replace(/(\d{3})(?=\d)/g, "$1 ");
