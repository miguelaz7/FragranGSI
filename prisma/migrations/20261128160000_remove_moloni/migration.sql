-- Retira o Moloni da BD (28/11): a app passou a usar só o SAP.
-- Também sai o sapDraftUuid: era dos clientes criados por API (rascunho + ativação);
-- agora o robô (RPA) cria e ativa no Fiori, e não havia nenhum cliente em rascunho.

-- Clientes: ligação ao Moloni e rascunho antigo do SAP
DROP INDEX "User_moloniCustomerId_key";
DROP INDEX "User_sapDraftUuid_key";
ALTER TABLE "User" DROP COLUMN "moloniCustomerId",
DROP COLUMN "sapDraftUuid";

-- Encomendas: o nº da fatura fica com um nome genérico (RENAME mantém os valores)
ALTER TABLE "Order" DROP COLUMN "moloniDocumentId";
ALTER TABLE "Order" RENAME COLUMN "moloniDocumentNo" TO "invoiceNo";

-- Ligação dos materiais aos artigos do Moloni
DROP TABLE "MoloniProduct";
