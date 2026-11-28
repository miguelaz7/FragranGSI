-- Venda no SAP (SD) pelo robô depois do checkout (28/11): nº da encomenda de venda, da
-- entrega e o PDF da fatura. Só acrescenta colunas (não mexe nos dados existentes).
-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "invoicePdf" TEXT,
ADD COLUMN     "sapDelivery" TEXT,
ADD COLUMN     "sapSalesOrder" TEXT;

