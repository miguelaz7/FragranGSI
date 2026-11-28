// RPA: cria o preço de venda (PR00) de um perfume na app Fiori "Manage Prices - Sales".
// Passos manuais: Create → PR00 / tabela 304 → DS00 / WH / material → validade a partir
// de hoje → valor em EUR por 1 EA → Save. Fica "Released" sem aprovação.
import { assertCodigo, openFiori, screenshots, settle, passo } from "./fiori.mjs";

const ORG_VENDAS = "DS00";
const CANAL = "WH";

/** Cria o PR00 de `codigo` com o valor `preco` (EUR). `ensaio`: preenche mas não grava. */
export async function criarPreco({ codigo, preco, ensaio = false, visivel = false }) {
  assertCodigo(codigo);
  if (!(preco > 0 && preco <= 99_999)) throw new Error("Preço inválido");

  // Data de hoje no fuso do servidor SAP (Alemanha), no formato da interface em inglês
  const hoje = new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/Berlin", month: "2-digit", day: "2-digit", year: "numeric",
  }).format(new Date());

  const { browser, page } = await openFiori("PricesInSales-manage", { visivel });
  const shot = screenshots(page, `${codigo}-preco`);
  let gravado = false;

  try {
    passo("Abrir Manage Prices - Sales e carregar em Create");
    const criar = page.getByRole("button", { name: "Create", exact: true }).first();
    await criar.waitFor({ timeout: 120_000 });
    await settle(page, 2000);
    await criar.click();
    await settle(page, 2000);

    // A linha nova é a primeira da tabela; os campos estão pela ordem das colunas
    const linha = page.getByRole("row").nth(1);
    const campo = (i) => linha.locator("input:not([type=hidden])").nth(i);
    const escrever = async (i, valor) => {
      await campo(i).fill(String(valor));
      await campo(i).press("Tab");
      await settle(page, 800);
    };

    passo("Tipo de condição PR00 e tabela 304 (org. vendas / canal / produto)");
    await escrever(0, "PR00");
    await escrever(1, "304");
    await settle(page, 2000);
    // Depois da tabela 304, as colunas passam a ser só as desta combinação
    const colunas = (await page.getByRole("columnheader").allInnerTexts()).map((t) => t.trim()).filter(Boolean);
    const esperadas = ["Condition Type", "Condition Table", "Sales Organization", "Distribution Channel", "Product", "Valid From", "Valid To", "Condition Amount or Ratio"];
    if (esperadas.some((c, i) => colunas[i] !== c)) throw new Error("Colunas inesperadas: " + colunas.slice(0, 8).join(", "));

    passo(`Preencher ${ORG_VENDAS} / ${CANAL} / ${codigo}, válido de ${hoje}, ${preco.toFixed(2)} EUR por 1 EA`);
    await escrever(2, ORG_VENDAS);
    await escrever(3, CANAL);
    await escrever(4, codigo);
    await escrever(5, hoje);
    await escrever(7, preco.toFixed(2));
    await escrever(8, "EUR"); // a app propõe USD
    await escrever(10, "EA");
    await settle(page, 2000);
    await shot("preenchido");

    const valores = await linha.locator("input:not([type=hidden])").evaluateAll((els) => els.slice(0, 11).map((e) => e.value));
    console.log("  linha:", valores.join(" | "));
    if (valores[2] !== ORG_VENDAS || valores[3] !== CANAL || valores[4] !== codigo || valores[8] !== "EUR") {
      throw new Error("A linha não ficou com os valores pedidos");
    }

    if (ensaio) {
      console.log("\n✔ Ensaio concluído: o preço está preenchido, mas não carrego em Save.");
      return { codigo, gravado: false };
    }

    passo("Carregar em Save");
    await page.getByRole("button", { name: "Save", exact: true }).first().click();
    await settle(page, 4000);
    const erro = page.getByRole("alertdialog");
    if (await erro.isVisible().catch(() => false)) throw new Error("SAP: " + (await erro.innerText()).replace(/\s+/g, " "));
    await page.getByRole("button", { name: "Save", exact: true }).first().waitFor({ state: "hidden", timeout: 60_000 }).catch(() => {});
    const estado = (await page.getByRole("row").nth(1).innerText().catch(() => "")).replace(/\s+/g, " ");
    await shot("gravado");
    if (!/Released/.test(estado)) throw new Error("O preço não ficou Released: " + estado.slice(0, 200));
    gravado = true;
    console.log(`\n✔ Preço PR00 de ${codigo}: ${preco.toFixed(2)} EUR gravado no SAP (Released).`);
    return { codigo, gravado: true };
  } catch (e) {
    await shot("erro");
    throw e;
  } finally {
    if (!gravado) {
      // Cancel apaga o rascunho no SAP depois de confirmar "Delete" (alertdialog)
      passo("Cancelar e apagar o rascunho");
      await page.getByRole("button", { name: "Cancel", exact: true }).first().click().catch(() => {});
      const apagar = page.getByRole("alertdialog").getByRole("button", { name: "Delete", exact: true });
      await apagar.waitFor({ timeout: 30_000 }).catch(() => {});
      if (await apagar.isVisible().catch(() => false)) await apagar.click();
      await settle(page, 3000);
      await shot("cancelado");
    }
    await browser.close();
  }
}
