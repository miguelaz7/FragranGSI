// RPA: entrega com saída de mercadoria (o stock desce no SAP), pela transação VL01N no
// WebGUI (Create Outbound Delivery with Order Reference), sem OData.
// Passos (testados à mão a 28/11, entrega 80000269): ponto de expedição HD00 → data de
// seleção (≥ data confirmada da encomenda) → encomenda → Enter → separador Picking:
// depósito TG00 e quantidade separada = quantidade a entregar → Post Goods Issue.
// O WebGUI corre num iframe do launchpad; os campos têm "title" estáveis.
// IMPORTANTE: sair sempre da transação e terminar a sessão (também em erro): uma sessão
// esquecida deixa a encomenda bloqueada ("being processed by user …") até expirar.
import { openFiori, screenshots, settle, passo } from "./fiori.mjs";

const PONTO_EXPEDICAO = "HD00";
const DEPOSITO = "TG00";

/** Data no formato da interface em inglês (MM/DD/YYYY), daqui a `dias` dias. */
function dataDaqui(dias) {
  const d = new Date(Date.now() + dias * 86_400_000);
  return `${String(d.getMonth() + 1).padStart(2, "0")}/${String(d.getDate()).padStart(2, "0")}/${d.getFullYear()}`;
}

/** Texto da barra de estado do WebGUI (mensagens do SAP). */
async function mensagem(gui) {
  return ((await gui.locator("#msgarea, [id*='msgarea'], .lsMessageBar").first().innerText().catch(() => "")) || "").replace(/\s+/g, " ").trim();
}

/**
 * Cria a entrega da encomenda `salesOrder` (VL01N) e dá saída de mercadoria. Se a entrega já
 * existir (`delivery`, ex.: uma tentativa anterior gravou-a sem saída), abre-a no VL02N e só
 * faz o Picking e a saída. Devolve { delivery }. `ensaio`: preenche tudo mas sai sem gravar.
 */
export async function entregarEncomenda({ salesOrder, delivery: existente = null, ensaio = false, visivel = false }) {
  if (!/^\d{1,10}$/.test(salesOrder ?? "")) throw new Error("Nº da encomenda inválido");
  if (existente && !/^\d{1,10}$/.test(existente)) throw new Error("Nº da entrega inválido");

  const app = existente ? "OutboundDelivery-changeInWebGUI" : "OutboundDelivery-createInWebGUI";
  const { browser, page } = await openFiori(app, { visivel });
  const shot = screenshots(page, `entrega-${salesOrder}`);
  const frame = () => page.frames().filter((f) => f.url().includes("/its/webgui")).pop();
  const gui = page.frameLocator("iframe[src*='/its/webgui'], iframe").first();
  const campo = (titulo) => gui.locator(`input[title="${titulo}"]`).first();

  try {
    if (existente) {
      passo(`VL02N: entrega ${existente} (da encomenda ${salesOrder})`);
      const numero = gui.locator("input[title='Delivery'], input[title='Outbound Delivery']").first();
      await numero.waitFor({ timeout: 120_000 });
      await settle(page, 2000);
      await numero.fill(existente);
      await numero.press("Enter");
    } else {
      passo(`VL01N: ponto ${PONTO_EXPEDICAO}, encomenda ${salesOrder}`);
      await campo("Order").waitFor({ timeout: 120_000 });
      await settle(page, 2000);
      await campo("Shipping Point / Receiving Point").fill(PONTO_EXPEDICAO);
      // A data de seleção tem de cobrir a data confirmada (hoje + ~4 dias): 30 dias chega
      await campo("Delivery Selection Date").fill(dataDaqui(30));
      await campo("Order").fill(salesOrder);
      await campo("Order").press("Enter");
    }

    // Ou abre a vista geral da entrega (com o separador Picking), ou o SAP dá erro
    const picking = gui.getByText("Picking", { exact: true }).first();
    const abriu = await picking.waitFor({ timeout: 60_000 }).then(() => true, () => false);
    if (!abriu) throw new Error("O SAP não abriu a entrega: " + ((await mensagem(gui)) || "sem mensagem"));
    await settle(page, 2000);
    const delivery = existente;

    passo(`Picking: depósito ${DEPOSITO} e quantidade separada`);
    await picking.click();
    await settle(page, 4000);
    // A tabela é uma grelha do WebGUI: células com id "…[linha,coluna]" (linha 0 = cabeçalho).
    // As colunas descobrem-se pelo "title" do cabeçalho; uma célula fica editável ao clicar.
    const f = frame();
    const coluna = async (titulo) => {
      const id = await f.locator(`th[title="${titulo}"]`).first().getAttribute("id").catch(() => null);
      const c = id?.match(/\[0,(\d+)\]$/)?.[1];
      if (!c) throw new Error(`Não encontrei a coluna "${titulo}" no separador Picking`);
      return { prefixo: id.replace(/\[0,\d+\]$/, ""), c: Number(c) };
    };
    const sloc = await coluna("Stor.Loc");
    const entregue = await coluna("Quantity Actually Delivered");
    const separada = await coluna("Picked Quantity");
    const celula = (col, r) => f.locator(`[id="${col.prefixo}[${r},${col.c}]"]`).first();
    const escrever = async (col, r, valor) => {
      await celula(col, r).click();
      await settle(page, 400);
      await page.keyboard.press("Control+A");
      await page.keyboard.type(valor);
    };
    let linhas = 0;
    for (let r = 1; r <= 50; r++) {
      if (!(await celula(entregue, r).count())) break;
      const qtd = (await celula(entregue, r).innerText().catch(() => "")).trim();
      if (!qtd) break; // fim das linhas com itens
      await escrever(sloc, r, DEPOSITO);
      await escrever(separada, r, qtd);
      linhas += 1;
    }
    if (!linhas) throw new Error("A entrega não tem linhas para separar");
    await page.keyboard.press("Enter");
    await settle(page, 4000);
    const aviso = await mensagem(gui);
    if (/error|not possible|does not exist/i.test(aviso)) throw new Error("SAP: " + aviso);
    // Depois do Enter, a linha deve ficar com o depósito e a quantidade separada
    const confirmado = (await celula(sloc, 1).innerText().catch(() => "")).trim() || (await celula(sloc, 1).locator("input").inputValue().catch(() => ""));
    if (process.env.RPA_DEBUG) console.log("SLoc linha 1:", JSON.stringify(confirmado), "| mensagem:", aviso);
    await shot("picking");

    if (ensaio) {
      console.log("\n✔ Ensaio concluído: a entrega está preenchida, mas não carrego em Post Goods Issue.");
      return { delivery: null };
    }

    passo("Post Goods Issue (grava a entrega e dá saída do stock)");
    await gui.getByText("Post Goods Issue", { exact: true }).first().click();
    await settle(page, 6000);
    const resposta = await mensagem(gui);
    const gravada = resposta.match(/(\d{8,10}) has been saved/)?.[1] ?? resposta.match(/Outbound Delivery (\d+)/)?.[1] ?? (/has been saved/.test(resposta) ? delivery : null);
    if (!gravada) throw new Error("O SAP não confirmou a saída de mercadoria: " + (resposta || "sem mensagem"));
    await shot("saida");
    console.log(`\n✔ Entrega ${gravada} gravada e saída de mercadoria lançada.`);
    return { delivery: gravada };
  } catch (e) {
    await shot("erro");
    throw e;
  } finally {
    // Sair da transação (sem gravar, se ainda estiver a meio) e do WebGUI, para não deixar a
    // encomenda bloqueada: Exit (respondendo "No" a gravar) e
    // voltar à página inicial do launchpad, que fecha a sessão do WebGUI no servidor.
    for (let i = 0; i < 2; i++) {
      const sair = gui.getByText("Exit", { exact: true }).first();
      if (!(await sair.isVisible().catch(() => false))) break;
      await sair.click().catch(() => {});
      await settle(page, 2000);
      // "Gravar antes de sair?" → No: no ensaio ou depois de um erro não se grava nada (um "Yes"
      // aqui grava a entrega sem saída de mercadoria; depois da saída já não há nada por gravar)
      const nao = gui.getByRole("button", { name: "No", exact: true }).or(gui.getByText("No", { exact: true })).first();
      if (await nao.isVisible().catch(() => false)) await nao.click().catch(() => {});
      await settle(page, 2000);
    }
    await page.evaluate(() => { window.location.hash = "#Shell-home"; }).catch(() => {});
    await settle(page, 5000);
    await browser.close();
  }
}
