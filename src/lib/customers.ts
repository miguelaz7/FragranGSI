import "server-only";
import { db } from "@/lib/db";
import type { User } from "@/generated/prisma/client";
import { activateCustomerDraft, checkCustomerDraft, createCustomerDraft, deleteCustomerDraft, updateSapCustomer } from "@/lib/integration/sap-customers";

// Registo de clientes: guarda na BD e cria o parceiro de negócios no SAP (ativo, com o
// nº guardado em sapBusinessPartner). Se o SAP falhar, a conta fica criada e o erro
// fica no monitor de integração com "Tentar novamente". O NIF é validado na BD pela
// regra do dígito de controlo (o SAP não recebe o NIF nem o email).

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
const logReference = (user: User) => `Cliente ${user.id}`;

/**
 * Cria o rascunho (se ainda não existir) e ativa-o. O rascunho é guardado antes
 * de ativar: se a ativação falhar, repetir não cria outro.
 */
async function createSapCustomer(user: User) {
  const retry = { action: "cliente-sap", payload: { userId: user.id } };
  const reference = logReference(user);

  let draftUuid = user.sapDraftUuid;
  if (!draftUuid) {
    draftUuid = await createCustomerDraft(
      { name: user.name, address: user.address ?? "", postalCode: user.postalCode ?? "", city: user.city ?? "" },
      reference,
      retry,
    );
    await db.user.update({ where: { id: user.id }, data: { sapDraftUuid: draftUuid } });
  }

  const businessPartner = await activateCustomerDraft(draftUuid, reference, retry);
  await db.user.update({ where: { id: user.id }, data: { sapBusinessPartner: businessPartner, sapDraftUuid: null } });
}

/** Cria o cliente na BD e no SAP. */
export async function registerCustomer(data: NewCustomer) {
  // Sem password (clientes do backoffice), o cliente não consegue entrar na loja
  const user = await db.user.create({ data: { ...data, passwordHash: data.passwordHash ?? "" } });
  const sapOk = await createSapCustomer(user).then(() => true, () => false);
  return { user, sapOk };
}

/** Atualiza um cliente com o que aconteceu ao rascunho no SAP. Devolve-o atualizado. */
async function syncDraft(user: User): Promise<User> {
  if (!user.sapDraftUuid || user.sapBusinessPartner) return user;

  const others = await db.user.findMany({ where: { sapBusinessPartner: { not: null } }, select: { sapBusinessPartner: true } });
  const linked = others.map((u) => u.sapBusinessPartner!);
  const result = await checkCustomerDraft(user.sapDraftUuid, user.name, logReference(user), linked);

  if (result.state === "rascunho") return user;
  return db.user.update({
    where: { id: user.id },
    data: { sapDraftUuid: null, sapBusinessPartner: result.state === "ativo" ? result.businessPartner : null },
  });
}

/** Vê no SAP os clientes que ficaram em rascunho, porque podem ter sido ativados no Fiori. */
export async function syncSapDrafts() {
  const pending = await db.user.findMany({ where: { sapDraftUuid: { not: null }, sapBusinessPartner: null } });
  for (const user of pending) await syncDraft(user);
}

/**
 * Apaga o rascunho do SAP e a conta na BD. Um parceiro já ativo não se apaga por API
 * e fica no SAP. Cada passo é guardado logo: se um falhar, voltar a apagar continua a
 * partir daí. Devolve o nº que ficou no SAP.
 */
export async function deleteCustomer(userId: string): Promise<{ sapBusinessPartner: string | null }> {
  // As encomendas têm de continuar ligadas a quem comprou
  const orders = await db.order.count({ where: { userId } });
  if (orders > 0) throw new Error("Este cliente tem encomendas e não pode ser apagado.");

  const user = await syncDraft(await db.user.findUniqueOrThrow({ where: { id: userId } }));
  if (user.sapDraftUuid) {
    await deleteCustomerDraft(user.sapDraftUuid, logReference(user));
    await db.user.update({ where: { id: user.id }, data: { sapDraftUuid: null } });
  }

  await db.user.delete({ where: { id: user.id } });
  return { sapBusinessPartner: user.sapBusinessPartner };
}

type ProfileChanges = Pick<User, "name" | "email" | "nif" | "address" | "postalCode" | "city">;

async function pushToSap(user: User) {
  if (!user.sapBusinessPartner) return;
  await updateSapCustomer(
    user.sapBusinessPartner,
    { name: user.name, address: user.address ?? "", postalCode: user.postalCode ?? "", city: user.city ?? "" },
    logReference(user),
    { action: "cliente-sap-dados", payload: { userId: user.id } },
  );
}

/** Altera os dados do cliente, na loja ou no backoffice. O SAP não recebe o email nem o NIF. */
export async function updateCustomer(userId: string, changes: ProfileChanges) {
  const user = await db.user.update({ where: { id: userId }, data: changes });
  const sapOk = await pushToSap(user).then(() => true, () => false);
  return { sapOk };
}

async function findUser(payload: unknown) {
  const { userId } = payload as { userId: string };
  return db.user.findUnique({ where: { id: userId } });
}

// "Tentar novamente" no monitor de integração. Não repetem o que já foi feito
// e não fazem nada se o cliente entretanto foi apagado.
export async function retryCustomerSap(payload: unknown) {
  const user = await findUser(payload);
  if (!user) return;
  // O rascunho pode ter sido ativado no Fiori depois do erro
  const current = await syncDraft(user);
  if (!current.sapBusinessPartner) await createSapCustomer(current);
}

export async function retryCustomerSapUpdate(payload: unknown) {
  const user = await findUser(payload);
  if (user) await pushToSap(user);
}
