// RPA: cria um perfume no SAP pela app Fiori "Manage Product Master Data", sem OData.
// Repete os passos manuais: copiar o material modelo OHMT1000 (só centro HD00 e
// cadeia DS00/WH), dar o código e o nome, trocar as descrições do capacete pelo nome
// do perfume (incluindo PT) e carregar em Create.
import { assertCodigo, openFiori, screenshots, settle, passo } from "./fiori.mjs";

const MODELO = "OHMT1000";
const CENTRO = "HD00";
const ORG_VENDAS = "DS00";
const CANAL = "WH";
// Textos do material modelo que têm de desaparecer das descrições
const TEXTOS_MODELO = /Off Road Helmet|Geländehelm|Casque VTT|Защитный/;

/**
 * Cria o material `codigo` com a descrição `nome`.
 * `ensaio`: faz tudo menos o Create e descarta o rascunho. `visivel`: mostra o browser.
 */
export async function criarMaterial({ codigo, nome, ensaio = false, visivel = false }) {
  assertCodigo(codigo);
  if (!nome?.trim() || nome.length > 40) throw new Error("Nome do perfume em falta ou com mais de 40 caracteres");

  const draftHash = `Material-manage&/C_Product(Product='${MODELO}',DraftUUID=guid'00000000-0000-0000-0000-000000000000',IsActiveEntity=true)`;
  const { browser, page } = await openFiori(draftHash, { visivel });
  const shot = screenshots(page, `${codigo}-material`);
  let rascunhoAberto = false;

  /** Numa sublista do diálogo de cópia, deixa marcadas só as linhas em que `manter(texto)` é verdade. */
  async function escolherLinhas(dialog, titulo, manter) {
    await dialog.getByText(titulo, { exact: true }).click();
    await settle(page, 1500);
    const linhas = dialog.getByRole("row");
    const mantidas = [];
    for (let i = 0; i < (await linhas.count()); i++) {
      const linha = linhas.nth(i);
      const caixa = linha.getByRole("checkbox");
      if ((await caixa.count()) === 0) continue;
      // A linha de cabeçalho também tem caixa ("selecionar tudo"): ignorar
      if (/sapMListTblHeader/.test((await linha.getAttribute("class")) ?? "")) continue;
      const texto = (await linha.innerText()).replace(/\s+/g, " ").trim();
      const marcada = (await caixa.first().getAttribute("aria-checked")) === "true";
      const quer = manter(texto);
      if (marcada !== quer) await caixa.first().click();
      if (quer) mantidas.push(texto);
    }
    await shot(titulo.replace(/\s/g, ""));
    if (mantidas.length !== 1) throw new Error(`${titulo}: esperava 1 linha a manter e encontrei ${mantidas.length}`);
    console.log(`  ${titulo}: fica só "${mantidas[0]}"`);
    // Voltar à lista principal do diálogo
    await dialog.getByRole("button", { name: /back|navigate/i }).first().click();
    await settle(page, 1000);
  }

  try {
    passo(`Abrir o material modelo ${MODELO} e carregar em Copy`);
    // O Copy do cabeçalho (as tabelas têm "Copy" com "LineItem" no id)
    const copiar = page.getByRole("button", { name: "Copy", exact: true }).and(page.locator(":not([id*='LineItem'])")).first();
    await copiar.waitFor({ timeout: 120_000 });
    await settle(page, 3000);
    await copiar.click({ timeout: 120_000 });
    const dialogo = page.getByRole("dialog");
    await dialogo.waitFor({ timeout: 60_000 });
    await settle(page);

    passo(`Escolher os dados a copiar: centro ${CENTRO} e cadeia ${ORG_VENDAS}/${CANAL}`);
    await escolherLinhas(dialogo, "Plants", (t) => t.includes(`(${CENTRO})`));
    await escolherLinhas(dialogo, "Distribution Chains", (t) => t.includes(ORG_VENDAS) && new RegExp(`\\b${CANAL}\\b`).test(t));
    await dialogo.getByRole("button", { name: "OK" }).click();

    passo(`Dar o código ${codigo} e o nome "${nome}"`);
    const criar = page.getByRole("dialog", { name: /Create Master Data Record/ });
    await criar.waitFor({ timeout: 60_000 });
    await settle(page, 1500);
    await criar.getByLabel(/Product Number/).fill(codigo);
    await criar.getByLabel(/Description/).fill(nome);
    await shot("codigo-nome");
    await criar.getByRole("button", { name: "OK" }).click();

    // O rascunho abre em modo de edição (botão "Discard Draft" no rodapé)
    await page.getByRole("button", { name: "Discard Draft" }).waitFor({ timeout: 180_000 });
    rascunhoAberto = true;
    await settle(page, 3000);
    // Se o SAP recusar o código (ex.: já existe), aparece um diálogo de erro
    const erro = page.getByRole("alertdialog");
    if (await erro.isVisible().catch(() => false)) throw new Error("SAP: " + (await erro.innerText()).replace(/\s+/g, " "));
    await shot("rascunho");

    passo("Trocar as descrições do material modelo pelo nome do perfume");
    // IDs estáveis da app (Fiori elements): linhas da tabela "to_Description"
    const campos = page.locator("[id*='to_Description::com.sap.vocabularies.UI.v1.LineItem-'] input:not([type=hidden])");
    let trocadas = 0;
    for (let i = 0; i < (await campos.count()); i++) {
      const campo = campos.nth(i);
      if (TEXTOS_MODELO.test(await campo.inputValue())) {
        await campo.fill(nome);
        await campo.press("Tab");
        trocadas += 1;
      }
    }
    console.log(`  ${trocadas} descrição(ões) trocada(s)`);

    passo("Acrescentar a descrição em português (PT)");
    const idiomas = [];
    for (let i = 0; i < (await campos.count()); i++) idiomas.push(await campos.nth(i).inputValue());
    if (!idiomas.some((v) => /^(PT|Portuguese.*)$/.test(v))) {
      await page.locator("[id$='--to_Description::com.sap.vocabularies.UI.v1.LineItem::addEntry']").click();
      await settle(page, 2500);
      // A linha nova fica com o idioma e o texto vazios
      const vazios = [];
      for (let i = 0; i < (await campos.count()); i++) {
        if ((await campos.nth(i).inputValue()) === "") vazios.push(campos.nth(i));
      }
      if (vazios.length < 2) throw new Error("Não encontrei a linha nova das descrições");
      await vazios[0].fill("PT");
      await vazios[0].press("Tab");
      await settle(page, 1500);
      await vazios[1].fill(nome);
      await vazios[1].press("Tab");
    }
    await settle(page, 2000);
    await campos.first().scrollIntoViewIfNeeded();
    await shot("descricoes");
    for (let i = 0; i < (await campos.count()); i++) {
      const v = await campos.nth(i).inputValue();
      if (TEXTOS_MODELO.test(v)) throw new Error("Ficou uma descrição do modelo: " + v);
    }

    if (ensaio) {
      console.log("\n✔ Ensaio concluído: o rascunho está pronto, mas não carrego em Create.");
      return { codigo, criado: false };
    }

    passo("Carregar em Create (ativa o material no SAP)");
    // Botão "Create" do rodapé (id ...--activate), não confundir com os "Create" das tabelas
    await page.locator("[id$='C_Product--activate']").click();
    // Depois de ativar, o endereço passa a apontar para o material ativo
    await page.waitForURL(new RegExp(`Product='${codigo}'.*IsActiveEntity=true`), { timeout: 180_000 });
    rascunhoAberto = false;
    await settle(page, 3000);
    await shot("ativo");
    console.log(`\n✔ Material ${codigo} "${nome}" criado e ativo no SAP.`);
    return { codigo, criado: true };
  } catch (e) {
    await shot("erro");
    throw e;
  } finally {
    // No ensaio, ou se algo falhou, descartar o rascunho para não deixar lixo no SAP
    if (rascunhoAberto) {
      passo("Descartar o rascunho");
      await page.getByRole("button", { name: "Discard Draft" }).click().catch(() => {});
      await settle(page, 1500);
      const confirmar = page.getByRole("button", { name: /^Discard$/ });
      if (await confirmar.isVisible().catch(() => false)) await confirmar.click();
      await settle(page, 3000);
      await shot("descartado");
    }
    await browser.close();
  }
}
