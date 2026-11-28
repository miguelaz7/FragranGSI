// RPA: fatura da entrega pela transação VF01 no WebGUI (Create Billing Document), sem OData.
// Passos: grelha "SD Document" ← nº da entrega → Enter → Save (Ctrl+S) → "Document 9000…
// has been saved". Com a empresa DE00 no cliente, a fatura passa à contabilidade sozinha.
// O PDF oficial: ao gravar, a saída RD00 vai para a impressora LOCL (front end), que no
// WebGUI entrega o PDF ao browser; o robô apanha esse download e grava-o em uploads/faturas/.
// Como na entrega: sair sempre da transação e do WebGUI (bloqueios).
import { mkdirSync, writeFileSync } from "node:fs";
import { openFiori, screenshots, settle, passo } from "./fiori.mjs";

const PASTA_PDF = "uploads/faturas";

/** Texto completo do ecrã do WebGUI (as mensagens do SAP aparecem na barra de estado). */
async function textoDoEcra(page) {
  const f = page.frames().filter((x) => x.url().includes("/its/webgui")).pop();
  return ((await f?.locator("body").innerText().catch(() => "")) ?? "").replace(/\s+/g, " ");
}

/** Sai da transação e do WebGUI (Exit, "No" a gravar, página inicial do launchpad). */
async function sair(page, gui) {
  for (let i = 0; i < 2; i++) {
    const exit = gui.getByText("Exit", { exact: true }).first();
    if (!(await exit.isVisible().catch(() => false))) break;
    await exit.click().catch(() => {});
    await settle(page, 2000);
    const nao = gui.getByRole("button", { name: "No", exact: true }).or(gui.getByText("No", { exact: true })).first();
    if (await nao.isVisible().catch(() => false)) await nao.click().catch(() => {});
    await settle(page, 2000);
  }
  await page.evaluate(() => { window.location.hash = "#Shell-home"; }).catch(() => {});
  await settle(page, 5000);
}

/**
 * Fatura a entrega `delivery`. Devolve { billingDocument, pdf } (pdf = nome do ficheiro em
 * uploads/faturas/, ou null se o SAP não o entregou). `ensaio`: mete a entrega mas não grava.
 */
export async function faturarEntrega({ delivery, ensaio = false, visivel = false }) {
  if (!/^\d{1,10}$/.test(delivery ?? "")) throw new Error("Nº da entrega inválido");

  const { browser, page } = await openFiori("BillingDocument-createBillingDocuments", { visivel });
  const shot = screenshots(page, `fatura-${delivery}`);
  const gui = page.frameLocator("iframe[src*='/its/webgui'], iframe").first();
  // O PDF pode vir como download ou numa janela nova: apanha os dois
  const pdfs = [];
  page.on("download", (d) => pdfs.push(d));
  page.context().on("page", (p) => pdfs.push(p));

  try {
    passo(`VF01: faturar a entrega ${delivery}`);
    const frame = () => page.frames().filter((x) => x.url().includes("/its/webgui")).pop();
    let celula;
    for (const fim = Date.now() + 120_000; !celula && Date.now() < fim; ) {
      await settle(page, 2000);
      const f = frame();
      // Primeira linha da grelha "SD Document" (id "…1[1,1]_c")
      if (f && (await f.locator("input[id$='[1,1]_c']").count())) celula = f.locator("input[id$='[1,1]_c']").first();
    }
    if (!celula) throw new Error("O VF01 não abriu");
    await celula.fill(delivery);
    await celula.press("Enter");
    // Sucesso = abre a vista dos itens da fatura (coluna "Invoiced Quantity"); senão, o SAP
    // ficou no ecrã inicial com uma mensagem (ex.: a entrega já foi faturada)
    let itens = false;
    for (const fim = Date.now() + 60_000; !itens && Date.now() < fim; ) {
      await settle(page, 2000);
      itens = /Invoiced Quantity/.test(await textoDoEcra(page));
    }
    if (!itens) throw new Error("O SAP não abriu a fatura da entrega: " + (await textoDoEcra(page)).slice(-300));
    await shot("itens");

    if (ensaio) {
      console.log("\n✔ Ensaio concluído: a entrega está na fatura, mas não carrego em Save.");
      return { billingDocument: null, pdf: null };
    }

    passo("Save (grava a fatura)");
    await page.keyboard.press("Control+S");
    let billingDocument;
    for (const fim = Date.now() + 120_000; !billingDocument && Date.now() < fim; ) {
      await settle(page, 2000);
      billingDocument = (await textoDoEcra(page)).match(/Document (\d{8,10}) (?:has been )?saved/)?.[1];
    }
    if (!billingDocument) throw new Error("O SAP não confirmou a fatura: " + (await textoDoEcra(page)).slice(-300));
    await shot("gravada");
    console.log(`  fatura ${billingDocument} gravada`);

    // PDF oficial (saída RD00 → LOCL): espera um pouco pelo download ou pela janela nova
    let pdf = null;
    for (const fim = Date.now() + 20_000; !pdfs.length && Date.now() < fim; ) await settle(page, 1000);
    for (const item of pdfs) {
      mkdirSync(PASTA_PDF, { recursive: true });
      const nome = `${billingDocument}.pdf`;
      if ("saveAs" in item) {
        await item.saveAs(`${PASTA_PDF}/${nome}`);
        pdf = nome;
      } else {
        const resposta = await item.waitForEvent("response", { predicate: (r) => /pdf/i.test(r.headers()["content-type"] ?? ""), timeout: 20_000 }).catch(() => null);
        if (resposta) {
          writeFileSync(`${PASTA_PDF}/${nome}`, await resposta.body());
          pdf = nome;
        }
      }
      if (pdf) break;
    }
    console.log(pdf ? `  PDF guardado em ${PASTA_PDF}/${pdf}` : "  (o SAP não entregou PDF ao gravar)");
    console.log(`\n✔ Fatura ${billingDocument} criada no SAP.`);
    return { billingDocument, pdf };
  } catch (e) {
    await shot("erro");
    throw e;
  } finally {
    await sair(page, gui);
    await browser.close();
  }
}

/**
 * PDF oficial da fatura: VF02 → Goto → Header → Output → seleciona a RD00 → Repeat output
 * (F6) → Display Means of Communication (F2): impressora LOCL + Print immediately → voltar
 * (F3) → Save (Ctrl+S). No WebGUI, a LOCL entrega o PDF ao browser (download ou janela
 * nova); fica em uploads/faturas/<nº>.pdf. Devolve o nome do ficheiro.
 */
export async function pdfDaFatura({ billingDocument, visivel = false }) {
  if (!/^\d{8,10}$/.test(billingDocument ?? "")) throw new Error("Nº da fatura inválido");

  const { browser, page } = await openFiori("BillingDocument-changeBillingDocument", { visivel, pdf: true });
  const shot = screenshots(page, `pdf-${billingDocument}`);
  const gui = page.frameLocator("iframe[src*='/its/webgui'], iframe").first();
  const frame = () => page.frames().filter((x) => x.url().includes("/its/webgui")).pop();
  // O PDF vem do serviço do SAP /sap/bc/bsp/sap/frontend_print/ (o WebGUI abre
  // show_front_request.htm, que o pede). Lido depois de o browser o abrir, o corpo já é o
  // visualizador de PDF; por isso o robô interceta o pedido, vai ele buscar a resposta ao SAP
  // (route.fetch, com a mesma sessão), guarda os bytes e entrega a resposta ao browser.
  // O PDF vem do serviço do SAP /sap/bc/bsp/sap/frontend_print/. O robô interceta o pedido
  // e vai ele buscá-lo (route.fetch, com a mesma sessão), como se fosse aberto num separador
  // normal; guarda os bytes e entrega a resposta ao browser.
  let pdfBytes = null;
  const vistos = [];
  await page.context().route(/\/bsp\/sap\/frontend_print\/\?/, async (route) => {
    const pedido = route.request();
    const headers = { ...pedido.headers(), accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8", "sec-fetch-dest": "document", "sec-fetch-mode": "navigate", "upgrade-insecure-requests": "1" };
    const resposta = await route.fetch({ headers }).catch(() => null);
    if (!resposta) return route.continue();
    const corpo = await resposta.body().catch(() => null);
    vistos.push(corpo?.subarray(0, 8).toString());
    if (corpo && corpo.subarray(0, 5).toString() === "%PDF-" && !pdfBytes) pdfBytes = corpo;
    if (process.env.RPA_DEBUG) console.log("frontend_print:", resposta.status(), resposta.headers()["content-type"], corpo?.length, JSON.stringify(corpo?.subarray(0, 8).toString()));
    await route.fulfill({ response: resposta, body: corpo ?? undefined });
  });
  const menu = async (...caminho) => {
    await gui.getByText("Menu", { exact: true }).first().click();
    await settle(page, 1200);
    for (const item of caminho) {
      await gui.getByText(item, { exact: true }).first().click();
      await settle(page, 1200);
    }
  };

  try {
    passo(`VF02: fatura ${billingDocument} → Output`);
    let campo;
    for (const fim = Date.now() + 120_000; !campo && Date.now() < fim; ) {
      await settle(page, 2000);
      const f = frame();
      if (f && (await f.locator("input[title='Billing Document']").count())) campo = f.locator("input[title='Billing Document']").first();
    }
    if (!campo) throw new Error("O VF02 não abriu");
    await campo.fill(billingDocument);
    await campo.press("Enter");
    await settle(page, 5000);
    await menu("Goto", "Header", "Output");
    await settle(page, 4000);

    passo("Repetir a saída RD00 para a impressora LOCL");
    // Seleciona a linha 1 (RD00) clicando numa célula, e Repeat output (F6)
    const f = frame();
    const linhaRd00 = f.locator("[id$='[1,2]'], [id$='[1,2]_c']").first();
    if (!/RD00/.test((await linhaRd00.innerText().catch(() => "")) + (await linhaRd00.inputValue().catch(() => "")))) {
      throw new Error("A fatura não tem a saída RD00");
    }
    await linhaRd00.click();
    await settle(page, 800);
    await menu("Edit", "Repeat output");
    await settle(page, 3000);
    // A linha nova (por processar) fica selecionada: abre o meio de comunicação (F2)
    await menu("Edit", "Display Means of Communication");
    await settle(page, 4000);
    const destino = gui.locator("input[title*='Logical destination' i], input[title*='Output Device' i], input[title*='output device' i]").first();
    await destino.waitFor({ timeout: 30_000 });
    await destino.fill("LOCL");
    const imediato = gui.locator("[title*='Print immediately' i], [title*='print immediately' i]").first();
    if ((await imediato.getAttribute("aria-checked").catch(() => null)) === "false") await imediato.click().catch(() => {});
    await shot("impressora");
    await gui.getByText("Back", { exact: true }).first().click().catch(() => page.keyboard.press("F3"));
    await settle(page, 3000);

    passo("Save (o SAP imprime para o browser)");
    await page.keyboard.press("Control+S");
    await settle(page, 4000);
    // A mensagem "Document … has been saved" vem com um botão Continue: o PDF pode só vir depois
    const continuar = gui.getByText("Continue", { exact: true }).first();
    if (await continuar.isVisible().catch(() => false)) await continuar.click().catch(() => {});
    for (const fim = Date.now() + 60_000; !pdfBytes && Date.now() < fim; ) await settle(page, 1000);
    await shot("depois");
    if (pdfBytes) {
      mkdirSync(PASTA_PDF, { recursive: true });
      writeFileSync(`${PASTA_PDF}/${billingDocument}.pdf`, pdfBytes);
      return `${billingDocument}.pdf`;
    }
    throw new Error("O SAP não entregou o PDF ao browser");
  } catch (e) {
    await shot("erro");
    throw e;
  } finally {
    await sair(page, gui);
    await browser.close();
  }
}
