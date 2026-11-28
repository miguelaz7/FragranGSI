// RPA: lança uma entrada de stock (Initial Entry = movimento 561) na app Fiori "Manage Stock".
// Passos manuais: abrir o material no centro HD00 → botão de movimento na linha do
// depósito TG00 (coluna Unrestricted-Use) → quantidade → Post → OK no "Success".
// Nesta app o nosso utilizador só tem a operação "Initial Entry" (não há saídas).
import { assertCodigo, openFiori, screenshots, settle, passo } from "./fiori.mjs";

const CENTRO = "HD00";
const DEPOSITO = "TG00";

/** Entrada de `qtd` unidades de `codigo`. `ensaio`: preenche mas carrega em Cancel. */
export async function entradaStock({ codigo, qtd, ensaio = false, visivel = false }) {
  assertCodigo(codigo);
  if (!Number.isInteger(qtd) || qtd < 1 || qtd > 10_000) throw new Error("Quantidade inválida");

  const { browser, page } = await openFiori(`Material-manageStock?Material=${codigo}&Plant=${CENTRO}`, { visivel });
  const shot = screenshots(page, `${codigo}-stock`);
  const linha = page.getByRole("row").filter({ hasText: `(${DEPOSITO})` });
  /** Stock "Unrestricted-Use" do depósito, lido da linha da tabela (ex.: "50.000 EA" → 50). */
  const stockAtual = async () =>
    Number((await linha.innerText()).match(/([\d,]+\.\d{3})\s*EA/)?.[1].replace(/,/g, "") ?? NaN);

  try {
    passo(`Abrir Manage Stock com ${codigo} no centro ${CENTRO}`);
    await page.getByRole("button", { name: "Add Storage Location" }).waitFor({ timeout: 120_000 });
    await settle(page, 2000);
    // O material copiado do modelo já traz o depósito TG00; se faltar, para (não adivinhamos)
    if ((await linha.count()) === 0) throw new Error(`O material não tem o depósito ${DEPOSITO}`);
    const antes = await stockAtual();
    console.log(`  stock atual em ${DEPOSITO}: ${antes} EA`);

    passo(`Entrada inicial de ${qtd} EA em ${DEPOSITO}`);
    await linha.getByRole("button").first().click(); // coluna Unrestricted-Use
    const dialogo = page.getByRole("dialog").filter({ hasText: "Stock Change" });
    await dialogo.waitFor({ timeout: 60_000 });
    await settle(page, 1500);
    if (!(await dialogo.innerText()).includes("Initial Entry")) throw new Error("A operação proposta não é Initial Entry");
    const quantidade = dialogo.locator("[id$='idInputQuantity-input-inner']");
    await quantidade.fill(String(qtd));
    await quantidade.press("Tab");
    await dialogo.locator("[id$='idInputHeaderText-inner']").fill("Entrada fragranGSI (RPA)");
    await settle(page, 1000);
    await shot("preenchido");

    if (ensaio) {
      await dialogo.getByRole("button", { name: "Cancel", exact: true }).click();
      console.log("\n✔ Ensaio concluído: quantidade preenchida, mas não carrego em Post.");
      return { codigo, antes, depois: antes, documento: null };
    }

    passo("Carregar em Post");
    await dialogo.getByRole("button", { name: "Post", exact: true }).click();
    // O SAP responde com "Success — Material document 49000…/2026 created" ou com um erro
    const resposta = page.getByRole("dialog").or(page.getByRole("alertdialog")).filter({ hasText: /Success|Error|Erro/ }).first();
    await resposta.waitFor({ timeout: 120_000 });
    const texto = (await resposta.innerText()).replace(/\s+/g, " ");
    await shot("resposta");
    const documento = texto.match(/Material document (\d+\/\d{4})/)?.[1];
    if (!documento) throw new Error("SAP: " + texto);
    console.log(`  documento de material: ${documento}`);
    await resposta.getByRole("button", { name: "OK", exact: true }).click();
    await settle(page, 3000);
    const depois = await stockAtual();
    console.log(`  stock em ${DEPOSITO} depois: ${depois} EA`);
    console.log(`\n✔ Entrada de ${qtd} EA de ${codigo} lançada no SAP (documento ${documento}).`);
    return { codigo, antes, depois, documento };
  } catch (e) {
    await shot("erro");
    throw e;
  } finally {
    await browser.close();
  }
}
