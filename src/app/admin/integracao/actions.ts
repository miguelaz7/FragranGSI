"use server";

import { refresh, updateTag } from "next/cache";
import { after } from "next/server";
import { db } from "@/lib/db";
import { sapGet } from "@/lib/integration/sap";
import { withLog } from "@/lib/integration/log";
import { retryCustomerSapRpa, retryCustomerSapUpdateRpa } from "@/lib/customers";
import { retryDiscountRpa, retryPriceRpa, retryProductRpa, retryStockRpa } from "@/lib/rpa-products";
import { retrySaleRpa } from "@/lib/sales";
import { getCatalog } from "@/lib/catalog";
import { modoDemo, setModoDemo } from "@/lib/rpa/fiori.mjs";

// Ações do monitor de integração. Os erros não são relançados: cada chamada
// já fica registada no IntegrationLog por withLog() e aparece na tabela.
// TODO(admin): confirmar que quem chama é admin (getCurrentUser) antes de executar.

// "Tentar novamente": cada operação repetível tem aqui a sua função,
// identificada pelo retryAction guardado no registo do erro.
const RETRY_HANDLERS: Record<string, (payload: unknown) => Promise<void>> = {
  "sync-catalogo": readCatalogAgain,
  // Clientes e produtos: pelo Fiori (RPA). Os erros antigos de quando se escrevia por
  // OData (cliente-sap, cliente-sap-dados, preco-sap, material-sap, stock-sap) já não
  // têm "Tentar novamente"
  "cliente-sap-rpa": retryCustomerSapRpa,
  "cliente-sap-dados-rpa": retryCustomerSapUpdateRpa,
  "produto-sap-rpa": retryProductRpa,
  "preco-sap-rpa": retryPriceRpa,
  "desconto-sap-rpa": retryDiscountRpa,
  "stock-sap-rpa": retryStockRpa,
  "venda-sap-rpa": retrySaleRpa,
};

export async function canRetry(action: string | null) {
  return !!action && action in RETRY_HANDLERS;
}

/**
 * Volta a ler o catálogo do SAP já, sem esperar que a cache (1 min) expire: útil depois
 * de mexer à mão no Fiori (Manage Prices, Manage Stock). Os erros ficam no monitor.
 */
async function readCatalogAgain() {
  updateTag("catalogo");
  await getCatalog();
}

/** Botão «Sincronizar com o SAP» (backoffice: produtos, dashboard e monitor). */
export async function syncCatalogNow() {
  try {
    await readCatalogAgain();
  } catch {}
  refresh();
}

/** Liga/desliga o modo demonstração dos robôs (browser com janela, ver `modoDemo` em fiori.mjs). */
export async function toggleRobotDemo() {
  setModoDemo(!modoDemo());
  refresh();
}

export async function testSap() {
  try {
    await withLog({ system: "SAP", operation: "GET UI_PRODUCTLIST (service document)", reference: "Teste de ligação" }, () =>
      sapGet<{ EntitySets: string[] }>("UI_PRODUCTLIST", ""),
    );
  } catch {}
  refresh();
}

export async function retryLog(formData: FormData) {
  const log = await db.integrationLog.findUnique({ where: { id: String(formData.get("id")) } });
  const handler = log?.retryAction ? RETRY_HANDLERS[log.retryAction] : undefined;
  if (!log || log.status !== "Erro" || !handler) return;

  const attempt = async () => {
    try {
      await handler(log.retryPayload ? JSON.parse(log.retryPayload) : null);
      // Funcionou: o erro original fica marcado como resolvido
      await db.integrationLog.update({ where: { id: log.id }, data: { status: "Resolvido" } });
    } catch {
      // Voltou a falhar: a nova tentativa já ficou registada como um novo erro
    }
  };
  // O robô (RPA) demora minutos no Fiori: corre depois de responder e o monitor vai
  // mostrando os passos; as outras repetições são rápidas e esperam pelo resultado
  if (log.retryAction?.endsWith("-rpa")) after(attempt);
  else await attempt();
  refresh();
}

/** Fecha um erro à mão (ex.: credenciais corrigidas no .env). Fica registado no próprio log. */
export async function markResolved(formData: FormData) {
  const log = await db.integrationLog.findUnique({ where: { id: String(formData.get("id")) } });
  if (!log || log.status !== "Erro") return;
  const when = new Date().toLocaleString("pt-PT", { timeZone: "Europe/Lisbon" });
  await db.integrationLog.update({
    where: { id: log.id },
    data: { status: "Resolvido", message: `${log.message ?? ""}\n— Marcado como resolvido manualmente em ${when}.`.trim() },
  });
  refresh();
}
