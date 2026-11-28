"use server";

import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getCartId } from "@/lib/cart";
import { updateCustomer } from "@/lib/customers";
import { normalizeCustomer, validateCustomer } from "@/lib/customer-validation";
import { db } from "@/lib/db";
import { CheckoutError, placeOrder } from "@/lib/sales";

// "Pagar" no checkout. O pagamento é simulado (projeto académico): a encomenda fica logo
// confirmada e a venda no SAP (encomenda de venda → saída de stock → fatura) é feita pelo
// robô em segundo plano (lib/sales.ts).

const text = (fd: FormData, name: string) => String(fd.get(name) ?? "").trim();

/** Volta ao checkout com uma mensagem (mostrada por cima do formulário). */
function voltar(mensagem: string): never {
  redirect(`/checkout?erro=${encodeURIComponent(mensagem)}`);
}

export async function pay(fd: FormData) {
  const user = await getCurrentUser();
  if (!user) redirect("/conta?voltar=checkout");
  if (fd.get("terms") !== "on") voltar("Tens de aceitar os termos e condições.");

  // Os dados da entrega e da fatura são os da conta: se mudaram aqui, atualiza-os (o robô
  // passa-os também ao parceiro no SAP)
  const changes = normalizeCustomer({
    name: [text(fd, "firstName"), text(fd, "lastName")].filter(Boolean).join(" "),
    email: text(fd, "email").toLowerCase(),
    nif: text(fd, "nif") || null,
    address: text(fd, "address"),
    postalCode: text(fd, "postalCode"),
    city: text(fd, "city"),
  });
  const errors = validateCustomer(changes);
  const primeiro = Object.values(errors)[0];
  if (primeiro) voltar(primeiro);
  if (changes.email !== user.email && (await db.user.findUnique({ where: { email: changes.email } }))) {
    voltar("Já existe uma conta com este email.");
  }
  const mudou = (["name", "email", "nif", "address", "postalCode", "city"] as const).some((k) => (user[k] ?? null) !== (changes[k] ?? null));
  if (mudou) await updateCustomer(user.id, changes);

  const cartId = await getCartId();
  if (!cartId) voltar("O carrinho está vazio.");

  let orderId: number;
  try {
    orderId = await placeOrder(user.id, cartId);
  } catch (err) {
    if (err instanceof CheckoutError) voltar(err.message);
    voltar("Não foi possível confirmar a encomenda agora. Tenta outra vez daqui a pouco.");
  }
  redirect(`/confirmacao/${orderId}`);
}
