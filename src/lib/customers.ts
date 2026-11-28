import "server-only";
import { after } from "next/server";
import { db } from "@/lib/db";
import type { User } from "@/generated/prisma/client";
import { withLog } from "@/lib/integration/log";
import { checkCustomerDraft, findOwnPartner } from "@/lib/integration/sap-customers";
import { alterarCliente, criarCliente } from "@/lib/rpa/cliente.mjs";
import { enqueueRpa } from "@/lib/rpa-queue";

// Clientes: a conta fica na BD e o parceiro de negócios (pessoa) no SAP, com o nº em
// sapBusinessPartner. Criar e alterar no SAP faz-se pelo Fiori, com um robô (RPA) em
// segundo plano (after): a conta fica logo criada e o nº aparece quando o robô acaba
// (cerca de 1 min). Se o robô falhar, o erro fica no monitor com "Tentar novamente".
// O NIF valida-se pela regra do dígito de controlo; o SAP não recebe o NIF nem o email.

export type NewCustomer = {
  name: string;
  email: string;
  nif: string | null;
  address: string;
  postalCode: string;
  city: string;
  passwordHash?: string; // só nos clientes registados na loja
};

// Na referência do log vai o id: o nome e o email do cliente não ficam no log
const logReference = (user: Pick<User, "id">) => `Cliente ${user.id}`;

/** Nºs de parceiro já ligados a clientes da loja (para não ligar o mesmo a dois). */
async function linkedPartners() {
  const rows = await db.user.findMany({ where: { sapBusinessPartner: { not: null } }, select: { sapBusinessPartner: true } });
  return rows.map((r) => r.sapBusinessPartner!);
}

/** O robô cria o parceiro no Manage Customer Master Data e guarda o nº na conta. */
async function createSapCustomer(userId: string) {
  // Lê a conta só agora: se o cliente mudou os dados enquanto esperava na fila, vão os novos
  const user = await db.user.findUnique({ where: { id: userId } });
  if (!user || user.sapBusinessPartner) return; // apagado entretanto, ou já criado
  const reference = logReference(user);

  // Uma tentativa anterior pode ter ativado o parceiro sem a app guardar o nº: reaproveita
  const existing = await findOwnPartner(user.name, reference, await linkedPartners());
  const businessPartner =
    existing ??
    (await withLog(
      { system: "SAP", operation: "RPA Fiori: criar cliente (Manage Customer Master Data)", reference, retry: { action: "cliente-sap-rpa", payload: { userId } } },
      async () => (await criarCliente({ nome: user.name, morada: user.address ?? "", codigoPostal: user.postalCode ?? "", cidade: user.city ?? "" })).businessPartner,
    ));
  await db.user.update({ where: { id: user.id }, data: { sapBusinessPartner: businessPartner, sapDraftUuid: null } });
}

/** O robô muda no SAP o nome e a morada de um parceiro que já existe. */
async function updateSapCustomer(userId: string) {
  const user = await db.user.findUnique({ where: { id: userId } });
  if (!user?.sapBusinessPartner) return; // sem parceiro ainda: a criação já leva os dados novos
  await withLog(
    { system: "SAP", operation: "RPA Fiori: alterar cliente (Manage Customer Master Data)", reference: logReference(user), retry: { action: "cliente-sap-dados-rpa", payload: { userId } } },
    () => alterarCliente({ businessPartner: user.sapBusinessPartner!, nome: user.name, morada: user.address ?? "", codigoPostal: user.postalCode ?? "", cidade: user.city ?? "" }),
  );
}

/** Cria a conta na BD e manda o robô criar o parceiro no SAP (em segundo plano). */
export async function registerCustomer(data: NewCustomer) {
  // Sem password (clientes do backoffice), o cliente não consegue entrar na loja
  const user = await db.user.create({ data: { ...data, passwordHash: data.passwordHash ?? "" } });
  after(() => enqueueRpa(() => createSapCustomer(user.id)).catch(() => {}));
  return { user };
}

/** Altera os dados na BD e manda o robô atualizar o SAP. O SAP não recebe o email nem o NIF. */
export async function updateCustomer(userId: string, changes: Pick<User, "name" | "email" | "nif" | "address" | "postalCode" | "city">) {
  const before = await db.user.findUniqueOrThrow({ where: { id: userId } });
  const user = await db.user.update({ where: { id: userId }, data: changes });
  const sapChanged = (["name", "address", "postalCode", "city"] as const).some((k) => before[k] !== user[k]);
  if (sapChanged) after(() => enqueueRpa(() => updateSapCustomer(userId)).catch(() => {}));
  return { sapChanged };
}

/** Atualiza um cliente antigo com o que aconteceu ao rascunho no SAP. Devolve-o atualizado. */
async function syncDraft(user: User): Promise<User> {
  if (!user.sapDraftUuid || user.sapBusinessPartner) return user;
  const result = await checkCustomerDraft(user.sapDraftUuid, user.name, logReference(user), await linkedPartners());
  if (result.state === "rascunho") return user;
  return db.user.update({
    where: { id: user.id },
    data: { sapDraftUuid: null, sapBusinessPartner: result.state === "ativo" ? result.businessPartner : null },
  });
}

/**
 * Clientes antigos (criados por API) que ficaram em rascunho no SAP: vê se foram ativados
 * no Fiori. Os clientes novos não ficam em rascunho (o robô ativa ou descarta).
 */
export async function syncSapDrafts() {
  const pending = await db.user.findMany({ where: { sapDraftUuid: { not: null }, sapBusinessPartner: null } });
  for (const user of pending) await syncDraft(user);
}

/**
 * Apaga a conta na BD. O parceiro no SAP fica (um parceiro ativo não se apaga); um rascunho
 * antigo que ainda exista também fica, porque nesta versão a app não escreve no SAP por API
 * (descarta-se à mão no Fiori). Devolve o nº que ficou no SAP.
 */
export async function deleteCustomer(userId: string): Promise<{ sapBusinessPartner: string | null }> {
  // As encomendas têm de continuar ligadas a quem comprou
  const orders = await db.order.count({ where: { userId } });
  if (orders > 0) throw new Error("Este cliente tem encomendas e não pode ser apagado.");

  const user = await syncDraft(await db.user.findUniqueOrThrow({ where: { id: userId } }));
  await db.user.delete({ where: { id: user.id } });
  return { sapBusinessPartner: user.sapBusinessPartner };
}

// "Tentar novamente" no monitor de integração (correm em segundo plano, ver retryLog)
export async function retryCustomerSapRpa(payload: unknown) {
  const { userId } = payload as { userId: string };
  await enqueueRpa(() => createSapCustomer(userId));
}

export async function retryCustomerSapUpdateRpa(payload: unknown) {
  const { userId } = payload as { userId: string };
  await enqueueRpa(() => updateSapCustomer(userId));
}
