import { notFound } from "next/navigation";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { getSapInvoice, listPricesOn } from "@/lib/integration/sap-invoices";
import { InvoiceView } from "@/components/InvoiceView";

// Conteúdo das páginas da fatura (loja e backoffice). `ownerId`: na loja, só o dono da
// encomenda a pode ver.
export async function InvoicePage({ orderId, ownerId }: { orderId: number; ownerId?: string }) {
  await connection();
  if (!Number.isInteger(orderId)) notFound();
  const order = await db.order.findFirst({
    where: { id: orderId, ...(ownerId && { userId: ownerId }) },
    include: { items: true, user: true },
  });
  if (!order) notFound();
  if (!order.invoiceNo) {
    return <p className="rounded-[20px] bg-nevoa p-6 text-muted">A fatura desta encomenda ainda está a ser emitida no SAP. Volta daqui a uns minutos.</p>;
  }

  let invoice;
  try {
    invoice = await getSapInvoice(order.invoiceNo);
  } catch {
    return <p role="alert" className="rounded-[20px] bg-erro-bg p-6 font-semibold text-erro">Não foi possível ler a fatura {order.invoiceNo} do SAP agora. Tenta outra vez daqui a pouco.</p>;
  }
  if (!invoice) notFound();

  // Preço de tabela (PR00) na data de preço, para mostrar o desconto de cada linha
  const listPrices = await listPricesOn(invoice.items.map((i) => i.material), invoice.items[0]?.pricingDate ?? invoice.date);

  return <InvoiceView invoice={invoice} customer={order.user} listPrices={listPrices} orderId={order.id} paid={{ at: order.createdAt, amount: order.total }} />;
}
