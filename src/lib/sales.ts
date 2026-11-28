import "server-only";
import { after } from "next/server";
import { revalidateTag } from "next/cache";
import { db } from "@/lib/db";
import { createSapCustomer } from "@/lib/customers";
import { getStoreCatalog } from "@/lib/catalog";
import { withLog } from "@/lib/integration/log";
import { getSapStock } from "@/lib/integration/sap-stock";
import { criarEncomenda } from "@/lib/rpa/encomenda.mjs";
import { entregarEncomenda } from "@/lib/rpa/entrega.mjs";
import { faturarEntrega } from "@/lib/rpa/fatura.mjs";
import { enqueueRpa } from "@/lib/rpa-queue";

// Vendas: o checkout grava a encomenda na BD (rápido) e o robô faz a venda no SAP em segundo
// plano, pelo Fiori/WebGUI (ver CLAUDE.md → Vendas):
//   1. cliente com parceiro no SAP (cria-o se ainda não existir, por cópia do modelo)
//   2. encomenda de venda (Manage Sales Orders V2)  → Order.sapSalesOrder
//   3. entrega + saída de mercadoria (VL01N)        → Order.sapDelivery, status "Enviada"
//   4. fatura (VF01, passa sozinha à contabilidade) → Order.invoiceNo, invoiceStatus "emitida"
// Cada nº fica gravado logo que existe: o "Tentar novamente" continua do passo que falhou.

export class CheckoutError extends Error {}

/**
 * Unidades já vendidas na loja mas ainda sem saída de mercadoria no SAP (o stock do SAP só
 * desce no passo 3): contam como reservadas na validação do stock.
 */
async function reservedUnits(sapProduct: string) {
  const r = await db.orderItem.aggregate({
    _sum: { quantity: true },
    where: { sapProduct, order: { isDemo: false, sapDelivery: null } },
  });
  return r._sum.quantity ?? 0;
}

/**
 * Cria a encomenda a partir do carrinho do cliente: valida o stock ao vivo no SAP (menos o
 * reservado), grava a encomenda com os preços com IVA e esvazia o carrinho. Devolve o id.
 */
export async function placeOrder(userId: string, cartId: string) {
  const items = await db.cartItem.findMany({ where: { cartId } });
  if (items.length === 0) throw new CheckoutError("O carrinho está vazio.");

  const catalog = await getStoreCatalog();
  const lines: { sapProduct: string; name: string; quantity: number; unitPrice: number }[] = [];
  for (const item of items) {
    const product = catalog.find((p) => p.sapProduct === item.sapProduct);
    if (!product || product.price == null) throw new CheckoutError(`${item.sapProduct} já não está à venda.`);
    // Stock ao vivo (sem cache) menos o que já foi vendido e ainda não saiu do armazém
    const stock = (await getSapStock(item.sapProduct, `Checkout ${item.sapProduct}`)) - (await reservedUnits(item.sapProduct));
    if (item.quantity > stock) {
      throw new CheckoutError(stock > 0 ? `${product.name}: só há ${stock} unidade(s).` : `${product.name} esgotou entretanto.`);
    }
    lines.push({ sapProduct: item.sapProduct, name: product.name, quantity: item.quantity, unitPrice: product.price });
  }

  const total = Math.round(lines.reduce((s, l) => s + l.unitPrice * l.quantity, 0) * 100) / 100;
  const order = await db.$transaction(async (tx) => {
    const created = await tx.order.create({ data: { userId, total, items: { create: lines } } });
    await tx.cartItem.deleteMany({ where: { cartId } });
    return created;
  });

  // A venda no SAP demora minutos: corre depois de responder ao cliente
  after(() => enqueueRpa(() => runSale(order.id)).catch(() => {}));
  return order.id;
}

/** Referência da encomenda da loja no SAP (Customer Reference da encomenda de venda). */
export const shopReference = (orderId: number) => `LOJA-${orderId}`;

async function runSale(orderId: number) {
  const reference = `Encomenda ${orderId}`;
  const retry = { action: "venda-sap-rpa", payload: { orderId } };
  const step = <T>(operation: string, call: () => Promise<T>) =>
    withLog({ system: "SAP", operation: `RPA venda: ${operation}`, reference, retry }, call);

  let order = await db.order.findUniqueOrThrow({ where: { id: orderId }, include: { items: true, user: true } });
  if (order.isDemo) return;

  try {
    // 1. Parceiro do cliente no SAP
    if (!order.user.sapBusinessPartner) {
      await createSapCustomer(order.userId);
      order = await db.order.findUniqueOrThrow({ where: { id: orderId }, include: { items: true, user: true } });
      if (!order.user.sapBusinessPartner) throw new Error("O cliente ainda não tem parceiro no SAP (ver o monitor)");
    }

    // 2. Encomenda de venda
    if (!order.sapSalesOrder) {
      const { salesOrder } = await step("encomenda de venda (Manage Sales Orders V2)", () =>
        criarEncomenda({
          businessPartner: order.user.sapBusinessPartner!,
          referencia: shopReference(orderId),
          linhas: order.items.map((i) => ({ codigo: i.sapProduct, quantidade: i.quantity })),
        }),
      );
      order = await db.order.update({ where: { id: orderId }, data: { sapSalesOrder: salesOrder }, include: { items: true, user: true } });
    }

    // 3. Entrega + saída de mercadoria (o stock desce no SAP)
    if (!order.sapDelivery) {
      const { delivery } = await step("entrega e saída de mercadoria (VL01N)", () => entregarEncomenda({ salesOrder: order.sapSalesOrder! }));
      order = await db.order.update({ where: { id: orderId }, data: { sapDelivery: delivery, status: "Enviada" }, include: { items: true, user: true } });
      revalidateTag("catalogo", { expire: 0 }); // a loja vê o stock novo
    }

    // 4. Fatura (passa sozinha à contabilidade)
    if (!order.invoiceNo) {
      const { billingDocument } = await step("fatura (VF01)", () => faturarEntrega({ delivery: order.sapDelivery! }));
      await db.order.update({ where: { id: orderId }, data: { invoiceNo: billingDocument, invoiceStatus: "emitida" } });
    }
  } catch (err) {
    await db.order.update({ where: { id: orderId }, data: { invoiceStatus: "erro" } }).catch(() => {});
    throw err;
  }
}

// "Tentar novamente" no monitor (corre em segundo plano): continua do passo que falhou
export async function retrySaleRpa(payload: unknown) {
  const { orderId } = payload as { orderId: number };
  await db.order.updateMany({ where: { id: orderId, invoiceStatus: "erro" }, data: { invoiceStatus: "pendente" } });
  await enqueueRpa(() => runSale(orderId));
}

/** Para mostrar ao cliente quanto falta: o passo em curso da venda no SAP. */
export function saleProgress(order: { sapSalesOrder: string | null; sapDelivery: string | null; invoiceNo: string | null; invoiceStatus: string }) {
  if (order.invoiceNo) return "faturada" as const;
  if (order.invoiceStatus === "erro") return "erro" as const;
  if (order.sapDelivery) return "a faturar" as const;
  if (order.sapSalesOrder) return "a enviar" as const;
  return "a registar" as const;
}
