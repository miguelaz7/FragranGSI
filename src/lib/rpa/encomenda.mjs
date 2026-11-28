// RPA: encomenda de venda no SAP pela app Fiori "Manage Sales Orders - Version 2", sem OData.
// Passos (testados à mão a 28/11, encomenda 303): Create → diálogo (tipo Standard Order "OR",
// DS00 / WH / BI) → Create abre o rascunho → Sold-to Party → Customer Reference (obrigatória
// para ficar completa: vai o nº da encomenda da loja) → Incoterms e pagamento (vêm do cliente;
// se faltarem, preenche) → itens pela linha de criação (Product, Requested Quantity, Add Row)
// → Create no rodapé. O preço vem do PR00 (sem IVA).
import { assertCodigo, openFiori, screenshots, settle, passo } from "./fiori.mjs";

const TIPO = "OR";
const ORG_VENDAS = "DS00";
const CANAL = "WH";
const DIVISAO = "BI";

// IDs estáveis do rascunho (Fiori elements)
const campoCabecalho = (grupo, campo, sufixo = "Field-edit-inner") =>
  `input[id$='${grupo}::FormElement::DataField::${campo}::${sufixo}']`;

/** Lê a lista do botão "Incompleteness Info" (vazia = encomenda completa). */
async function pendentes(page) {
  const botao = page.getByRole("button", { name: "Incompleteness Info", exact: true });
  if (!(await botao.isEnabled().catch(() => false))) return [];
  await botao.click();
  await settle(page, 2000);
  const popover = page.locator(".sapMPopover, .sapMMessagePopover, [role=dialog]").last();
  const bruto = await popover.innerText().catch(() => "");
  if (process.env.RPA_DEBUG) console.log("INCOMPLETENESS:", JSON.stringify(bruto));
  // A frase genérica "You cannot complete all the missing data in this app." aparece sempre
  // no aviso amarelo e não indica nada em falta: só contam as linhas concretas (Item 10: … missing).
  const textos = bruto.split("\n").map((t) => t.trim())
    .filter((t) => /\bEnter |missing|required/i.test(t) && !/cannot complete all the missing data/i.test(t));
  await page.keyboard.press("Escape");
  await settle(page, 800);
  return textos;
}

/**
 * Cria a encomenda de `businessPartner` com as `linhas` [{ codigo, quantidade }].
 * `referencia`: o nº da encomenda da loja (Customer Reference). Devolve { salesOrder }.
 * `ensaio`: preenche tudo mas cancela em vez de gravar.
 */
export async function criarEncomenda({ businessPartner, referencia, linhas, ensaio = false, visivel = false }) {
  if (!/^\d{1,10}$/.test(businessPartner ?? "")) throw new Error("Nº de parceiro inválido");
  if (!referencia?.trim() || referencia.length > 35) throw new Error("Referência da encomenda inválida");
  if (!linhas?.length) throw new Error("A encomenda não tem linhas");
  for (const l of linhas) {
    assertCodigo(l.codigo);
    if (!Number.isInteger(l.quantidade) || l.quantidade < 1) throw new Error(`Quantidade inválida em ${l.codigo}`);
  }

  const { browser, page } = await openFiori("SalesOrder-manageV2", { visivel });
  const shot = screenshots(page, `encomenda-${referencia}`);
  let rascunhoAberto = false;

  try {
    passo("Abrir Manage Sales Orders V2 → Create");
    const criar = page.getByRole("button", { name: "Create", exact: true }).first();
    await criar.waitFor({ timeout: 120_000 });
    await settle(page, 2000);
    await criar.click();

    passo(`Tipo ${TIPO} (Standard Order), ${ORG_VENDAS} / ${CANAL} / ${DIVISAO}`);
    const dialogo = page.getByRole("dialog").first();
    await dialogo.waitFor({ timeout: 60_000 });
    await settle(page, 1500);
    const escreverDialogo = async (id, valor) => {
      const c = dialogo.locator(`[id$='APD_::${id}-inner-inner']`);
      await c.click();
      await c.fill(valor);
      await settle(page, 600);
      await c.press("Tab");
      await settle(page, 1000);
    };
    await escreverDialogo("SalesOrderType", TIPO); // escrever o código; escolher na lista fecha o diálogo
    await escreverDialogo("SalesOrganization", ORG_VENDAS);
    await escreverDialogo("DistributionChannel", CANAL);
    await escreverDialogo("OrganizationDivision", DIVISAO);
    await dialogo.getByRole("button", { name: "Create", exact: true }).click();

    const soldTo = page.locator(campoCabecalho("OrderData", "SoldToParty", "Field-edit-inner-inner"));
    await soldTo.waitFor({ timeout: 120_000 });
    rascunhoAberto = true;
    await settle(page, 2000);

    passo(`Cliente ${businessPartner} e referência ${referencia}`);
    await soldTo.fill(businessPartner);
    await soldTo.press("Tab");
    await settle(page, 4000);
    const referenciaCampo = page.locator(campoCabecalho("OrderData", "PurchaseOrderByCustomer"));
    await referenciaCampo.fill(referencia);
    await referenciaCampo.press("Tab");
    await settle(page, 1500);

    passo(`Itens: ${linhas.map((l) => `${l.quantidade} × ${l.codigo}`).join(", ")}`);
    // A secção dos itens só é carregada quando se vai até ela
    await page.getByRole("tab", { name: /^Items/ }).first().click({ timeout: 5000 }).catch(() => page.getByText("Items", { exact: true }).first().click());
    await settle(page, 2000);
    const linhaNova = page.locator("[id$='fe::table::_Item::LineItem::CreationRow-inner']");
    await linhaNova.waitFor({ timeout: 60_000 });
    await linhaNova.scrollIntoViewIfNeeded();
    await settle(page, 1500);
    // Na linha de criação os campos identificam-se pelo rótulo da coluna
    const campoDaLinha = async (rotulo) => {
      const ids = await linhaNova.locator("input:not([type=hidden])").evaluateAll((els, r) =>
        els.filter((e) => (e.getAttribute("aria-labelledby") ?? "").split(" ").some((i) => document.getElementById(i)?.innerText?.trim() === r)).map((e) => e.id),
      rotulo);
      if (!ids.length) throw new Error(`Não encontrei o campo "${rotulo}" na linha de itens`);
      return page.locator(`[id='${ids[0]}']`);
    };
    for (const { codigo, quantidade } of linhas) {
      const produto = await campoDaLinha("Product");
      await produto.fill(codigo);
      await produto.press("Tab");
      await settle(page, 2500);
      const qtd = await campoDaLinha("Requested Quantity");
      await qtd.fill(String(quantidade));
      await qtd.press("Tab");
      await settle(page, 1500);
      await page.locator("[id$='fe::table::_Item::LineItem::CreationRow-inner-applyBtn']").click();
      await settle(page, 4000);
    }
    // Confirma que as linhas entraram na tabela com o material certo
    // (em edição, o material está dentro de campos: lê os valores, não o texto)
    const tabela = (await page.locator("[id*='fe::table::_Item::LineItem'] input").evaluateAll((els) => els.map((e) => e.value))).join(" ");
    for (const { codigo } of linhas) {
      if (!tabela.includes(codigo)) throw new Error(`A linha de ${codigo} não entrou na encomenda`);
    }

    // Pagamento e Incoterms escrevem-se no cabeçalho DEPOIS dos itens: assim o SAP passa-os
    // às linhas (escritos antes, as linhas novas ficavam incompletas). Reescreve-se mesmo que
    // já venham do cliente, para garantir a propagação.
    passo("Pagamento 0001 e Incoterms EXW Heidelberg (cabeçalho → itens)");
    // A página mostra uma secção de cada vez (separadores): voltar a "General Information"
    // (botão da barra de secções com submenu: escolhe "Advanced Data", onde estão os termos)
    await page.getByRole("button", { name: /^General Information/ }).first().click();
    await settle(page, 1500);
    const submenu = page.getByRole("menuitem");
    if (await submenu.first().isVisible().catch(() => false)) {
      const avancado = submenu.filter({ hasText: "Advanced Data" });
      await ((await avancado.count()) ? avancado.first() : submenu.first()).click();
    }
    await page.locator(campoCabecalho("TermsConditions", "CustomerPaymentTerms", "Field-edit-inner-inner")).waitFor({ timeout: 60_000 });
    await settle(page, 1500);
    const reescrever = async (seletor, valor) => {
      const c = page.locator(seletor);
      await c.fill("");
      await c.press("Tab");
      await settle(page, 800);
      await c.fill(valor);
      await c.press("Tab");
      await settle(page, 1500);
    };
    await reescrever(campoCabecalho("TermsConditions", "CustomerPaymentTerms", "Field-edit-inner-inner"), "0001");
    await reescrever(campoCabecalho("TermsConditions", "IncotermsClassification", "Field-edit-inner-inner"), "EXW");
    await reescrever(campoCabecalho("TermsConditions", "IncotermsLocation1"), "Heidelberg");
    // Se o SAP perguntar se aplica a mudança aos itens, aceita
    const aplicar = page.getByRole("button", { name: /^(Yes|OK|Apply|Update)$/ });
    if (await aplicar.first().isVisible().catch(() => false)) await aplicar.first().click();
    await settle(page, 2000);
    await shot("preenchida");

    // O que ainda falta (Incompleteness Info): a encomenda tem de ficar completa para entregar
    const emFalta = await pendentes(page);
    if (emFalta.length) throw new Error("Encomenda incompleta: " + emFalta.join("; "));

    if (ensaio) {
      console.log("\n✔ Ensaio concluído: a encomenda está preenchida, mas não carrego em Create.");
      return { salesOrder: null };
    }

    passo("Carregar em Create (grava a encomenda)");
    await page.locator("[id$='fe::FooterBar::StandardAction::Save']").click();
    // O SAP responde "Standard Order NNN has been saved." (numa mensagem ou num diálogo)
    const ok = page.getByText(/Standard Order \d+ has been saved/).first();
    await ok.waitFor({ timeout: 180_000 }).catch(async () => {
      const msg = page.getByRole("alertdialog").or(page.getByRole("dialog"));
      const t = (await msg.first().innerText().catch(() => "")).replace(/\s+/g, " ");
      throw new Error("O SAP não gravou a encomenda" + (t ? `: ${t.slice(0, 300)}` : ""));
    });
    rascunhoAberto = false;
    const salesOrder = (await ok.innerText()).match(/Standard Order (\d+)/)[1];
    await shot("gravada");
    console.log(`\n✔ Encomenda de venda ${salesOrder} gravada no SAP.`);
    return { salesOrder };
  } catch (e) {
    await shot("erro");
    throw e;
  } finally {
    if (rascunhoAberto) {
      // Cancel → confirmar "Discard" apaga o rascunho
      passo("Cancelar e apagar o rascunho");
      await page.getByRole("button", { name: "Cancel", exact: true }).last().click().catch(() => {});
      await settle(page, 1500);
      const descartar = page.getByRole("button", { name: /^Discard$/ });
      if (await descartar.isVisible().catch(() => false)) await descartar.click();
      await settle(page, 2000);
    }
    await browser.close();
  }
}
