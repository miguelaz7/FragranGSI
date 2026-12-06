import "server-only";
import { IntegrationError } from "./log";

// Cliente genérico para os serviços OData v2 do SAP S/4HANA: SÓ LEITURA (GET).
// Usa autenticação básica; as credenciais vêm só do .env. Nesta versão a app não escreve
// no SAP por API: as escritas fazem-se pelo Fiori, com um robô (src/lib/rpa).

const TIMEOUT_MS = 30_000;

function config() {
  const { SAP_BASE_URL, SAP_USER, SAP_PASSWORD, SAP_CLIENT } = process.env;
  if (!SAP_BASE_URL || !SAP_USER || !SAP_PASSWORD) {
    throw new IntegrationError("SAP", "Ligação ao SAP não configurada (ver .env).");
  }
  return {
    baseUrl: SAP_BASE_URL.replace(/\/$/, ""),
    auth: "Basic " + Buffer.from(`${SAP_USER}:${SAP_PASSWORD}`).toString("base64"),
    client: SAP_CLIENT,
  };
}

// Estrutura organizacional (ver .env): só lemos os materiais do grupo
export function sapConfig() {
  const { SAP_PRODUCT_PREFIX, SAP_PLANT, SAP_SALES_ORG, SAP_DISTRIBUTION_CHANNEL } = process.env;
  return {
    prefix: SAP_PRODUCT_PREFIX ?? "PERF",
    plant: SAP_PLANT ?? "HD00",
    salesOrg: SAP_SALES_ORG ?? "DS00",
    channel: SAP_DISTRIBUTION_CHANNEL ?? "WH",
  };
}

/** Converte as datas OData v2 ("/Date(1775779200000)/") em Date. */
export function parseODataDate(value: string) {
  return new Date(Number(value.match(/\d+/)?.[0] ?? 0));
}

/**
 * Dia de hoje no SAP, para comparar com datas OData (que vêm a 00:00 UTC desse dia).
 * O servidor está na Alemanha: entre as 23:00 e as 00:00 de Portugal o SAP já está no dia
 * seguinte e um preço criado nessa hora é válido a partir de "amanhã". Comparar com a hora
 * atual (new Date()) deixava esse preço de fora durante essa hora.
 */
export function sapToday() {
  const [y, m, d] = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date()).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function buildUrl(service: string, path: string, query: Record<string, string> = {}) {
  const { baseUrl, client } = config();
  const url = new URL(`${baseUrl}/${service}/${path.replace(/^\//, "")}`);
  url.searchParams.set("$format", "json");
  if (client) url.searchParams.set("sap-client", client);
  // As descrições dos produtos são guardadas por idioma; os nossos estão em português
  url.searchParams.set("sap-language", "PT");
  for (const [k, v] of Object.entries(query)) url.searchParams.set(k, v);
  return url;
}

async function parseError(res: Response): Promise<IntegrationError> {
  const body = await res.text();
  let message = `SAP respondeu ${res.status}`;
  try {
    // Formato de erro OData v2: { error: { message: { value } } }
    const json = JSON.parse(body);
    message = json?.error?.message?.value ?? message;
  } catch {}
  return new IntegrationError("SAP", message, res.status, body);
}

function asIntegrationError(err: unknown): never {
  if (err instanceof IntegrationError) throw err;
  if (err instanceof Error && err.name === "TimeoutError") {
    throw new IntegrationError("SAP", `O SAP não respondeu em ${TIMEOUT_MS / 1000} s.`);
  }
  throw new IntegrationError("SAP", `Falha de rede ao contactar o SAP: ${(err as Error).message}`);
}

/** GET a uma entidade/coleção OData. Devolve o conteúdo de "d". */
export async function sapGet<T>(service: string, path: string, query?: Record<string, string>): Promise<T> {
  try {
    const res = await fetch(buildUrl(service, path, query), {
      headers: { Authorization: config().auth, Accept: "application/json" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
    if (!res.ok) throw await parseError(res);
    const json = await res.json();
    return json.d as T;
  } catch (err) {
    asIntegrationError(err);
  }
}
