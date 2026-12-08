// Funções comuns do RPA: abrir o Chromium, fazer login no Fiori do S20 e tirar screenshots.
// RPA = automação da interface: o script faz os mesmos cliques que faríamos à mão,
// com o nosso utilizador SAP, por isso só consegue o que esse utilizador consegue no Fiori.
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const { SAP_BASE_URL, SAP_USER, SAP_PASSWORD, SAP_CLIENT } = process.env;

function fioriUrl(hash) {
  if (!SAP_BASE_URL || !SAP_USER || !SAP_PASSWORD) {
    throw new Error("Falta SAP_BASE_URL, SAP_USER ou SAP_PASSWORD no .env");
  }
  // Interface em inglês: os textos dos botões ficam estáveis (e o Manage Stock exige EN)
  return `${new URL(SAP_BASE_URL).origin}/sap/bc/ui2/flp?sap-language=EN#${hash}`;
}

/**
 * Modo demonstração: com ele ligado, todos os robôs abrem o Chromium com janela (no WSL
 * aparece no Windows, pelo WSLg) e mais devagar, para se ver ao vivo o que fazem no Fiori.
 * Liga-se no monitor de integração; fica em memória no servidor (globalThis, como a fila
 * dos robôs) e volta a desligado quando o servidor reinicia. `RPA_VISIVEL=1` no ambiente
 * deixa-o sempre ligado (scripts de terminal).
 */
export function modoDemo() {
  return globalThis.__rpaModoDemo === true || process.env.RPA_VISIVEL === "1";
}

export function setModoDemo(ligado) {
  globalThis.__rpaModoDemo = ligado === true;
}

/**
 * Abre o browser e entra no Fiori. `visivel` mostra a janela (para demonstrações).
 * `pdf`: usa o Chromium completo (com visualizador de PDF); sem ele, o WebGUI entrega as
 * impressões em bruto (SAPWIN) em vez de PDF.
 */
export async function openFiori(hash, { visivel = false, pdf = false } = {}) {
  const url = fioriUrl(hash); // falha já se faltarem credenciais, antes de abrir o browser
  const mostrar = visivel || modoDemo();
  const browser = await chromium.launch({
    headless: !mostrar,
    // Com janela: uma pausa entre ações, para se acompanhar cada clique
    slowMo: mostrar ? 250 : 0,
    ...(mostrar && { args: ["--window-size=1460,1100"] }),
    ...(pdf && { channel: "chromium" }),
  });
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
    locale: "en-US",
    // O serviço de impressão do SAP (frontend_print) só converte para PDF quando o browser se
    // apresenta como um Chrome normal; ao "HeadlessChrome" entrega SAPWIN (formato de impressora)
    ...(pdf && { userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36" }),
  });
  await page.goto(url, { timeout: 90_000 });
  await page.locator("#USERNAME_FIELD-inner").fill(SAP_USER);
  await page.locator("#PASSWORD_FIELD-inner").fill(SAP_PASSWORD);
  if (SAP_CLIENT) await page.locator("#CLIENT_FIELD-inner").fill(SAP_CLIENT);
  await page.locator("#LOGIN_LINK").click();
  // Login aceite = o formulário desaparece e aparece a barra do Fiori
  const entrou = await page
    .locator(".sapUshellShellHead, #shell-header")
    .first()
    .waitFor({ timeout: 90_000 })
    .then(() => true, () => false);
  if (!entrou) {
    await browser.close();
    throw new Error("Login no Fiori recusado ou muito lento (ver SAP_USER/SAP_PASSWORD)");
  }
  // Depois do login o Fiori abre a página inicial: voltar ao endereço da app
  await page.goto(url, { timeout: 90_000 });
  // Cada robô fecha com browser.close(): antes disso, terminar a sessão no SAP. Sem logout,
  // cada execução deixava uma sessão aberta no servidor até expirar, e com muitas o Fiori
  // chegou a recusar logins (07/12).
  const fecharBrowser = browser.close.bind(browser);
  browser.close = async () => {
    await terminarSessao(page);
    return fecharBrowser();
  };
  return { browser, page };
}

/**
 * Logout: o endereço de logoff do SAP termina a sessão do utilizador no servidor (e apaga
 * os cookies dela). Se falhar, não impede o robô de acabar: a sessão expira sozinha.
 */
async function terminarSessao(page) {
  if (page.isClosed()) return;
  const resposta = await page
    .goto(`${new URL(SAP_BASE_URL).origin}/sap/public/bc/icf/logoff`, { timeout: 15_000 })
    .catch(() => null);
  if (!resposta || resposta.status() >= 400) console.log("  (logout no SAP falhou: a sessão expira sozinha)");
}

/**
 * Screenshots em rpa-screens/ (fora do git), para ver onde o robô parou. Por defeito só
 * se guarda o do erro; com RPA_SCREENSHOTS=1 no ambiente guardam-se todos os passos
 * (útil ao afinar um robô). `pessoal`: o ecrã mostra dados de clientes (nome, morada),
 * por isso só se guarda com RPA_SCREENSHOTS=1, nem em erro.
 */
export function screenshots(page, prefixo, { pessoal = false } = {}) {
  const todos = process.env.RPA_SCREENSHOTS === "1";
  let n = 0;
  return async (nome) => {
    n += 1;
    if (!todos && (pessoal || nome !== "erro")) return;
    mkdirSync("rpa-screens", { recursive: true });
    const path = `rpa-screens/${prefixo}-${String(n).padStart(2, "0")}-${nome}.png`;
    await page.screenshot({ path }).catch(() => {});
    console.log(`  [screenshot] ${path}`);
  };
}

/**
 * O Fiori demora a carregar: espera que desapareçam os indicadores de "ocupado" do UI5
 * e mais um pouco. (Não se usa "networkidle": o Fiori faz pedidos constantes e a espera
 * esgotava sempre os 60 s.)
 */
export async function settle(page, ms = 1500) {
  await page.waitForTimeout(300);
  await page
    // Só os indicadores de "ocupado". A camada cinzenta por trás de um diálogo aberto não
    // conta: com ela, cada espera dentro de um diálogo esgotava os 60 s.
    .waitForFunction(() => !document.querySelector(".sapUiLocalBusyIndicator, .sapUiBusy"), null, { timeout: 60_000 })
    .catch(() => {});
  await page.waitForTimeout(ms);
}

/** O S20 é partilhado por vários grupos: só mexemos em materiais do grupo (PERFnnn-093). */
export function assertCodigo(codigo) {
  if (!/^PERF\d{3}-093$/.test(codigo ?? "")) throw new Error(`Código inválido: ${codigo} (esperado PERFnnn-093)`);
}

export function passo(texto) {
  console.log(`\n▶ ${texto}`);
}
