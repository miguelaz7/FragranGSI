"use server";

import { refresh } from "next/cache";
import { after } from "next/server";
import { db } from "@/lib/db";
import { retrySaleRpa } from "@/lib/sales";

// Ações do detalhe da encomenda no backoffice.
// TODO(admin): confirmar que quem chama é admin (getCurrentUser) antes de executar.

const ESTADOS = ["Pendente", "Enviada", "Entregue"];

/** Estado logístico da encomenda (a saída de mercadoria no SAP já a põe em "Enviada"). */
export async function setOrderStatus(fd: FormData) {
  const id = Number(fd.get("id"));
  const status = String(fd.get("status") ?? "");
  if (!Number.isInteger(id) || !ESTADOS.includes(status)) return;
  await db.order.updateMany({ where: { id, isDemo: false }, data: { status } });
  refresh();
}

/** Repete a venda no SAP a partir do passo que falhou (o robô corre em segundo plano). */
export async function retrySale(fd: FormData) {
  const orderId = Number(fd.get("id"));
  if (!Number.isInteger(orderId)) return;
  after(() => retrySaleRpa({ orderId }).catch(() => {}));
  await db.order.updateMany({ where: { id: orderId, invoiceStatus: "erro" }, data: { invoiceStatus: "pendente" } });
  refresh();
}
