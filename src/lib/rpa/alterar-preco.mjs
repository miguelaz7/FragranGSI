// RPA: altera o valor de um preço PR00 que já existe, na app Fiori "Manage Prices - Sales".
// Passos manuais: filtro "Condition Record No." → Go → Edit (sem selecionar linhas: o Edit
// edita os registos filtrados, e desliga-se se houver uma linha selecionada) → novo valor
// → Save. O nº do registo vem de uma leitura OData (ler não mete nada no SAP).
import { assertCodigo, openFiori, screenshots, settle, passo } from "./fiori.mjs";

/**
 * Muda o PR00 `registo` (nº do registo de condição, ex.: "0000103208") de `codigo` de
 * `atual` para `preco` EUR. `ensaio`: preenche mas não grava (Cancel → Delete).
 */
export async function alterarPreco({ codigo, registo, atual, preco, ensaio = false, visivel = false }) {
  assertCodigo(codigo);
  if (!/^\d{1,10}$/.test(registo ?? "")) throw new Error("Nº do registo de condição inválido");
  if (!(preco > 0 && preco <= 99_999)) throw new Error("Preço inválido");

  const { browser, page } = await openFiori("PricesInSales-manage", { visivel });
  const shot = screenshots(page, `${codigo}-alterar-preco`);
  let emEdicao = false;
  let gravado = false;

  try {
    passo(`Filtrar Manage Prices - Sales pelo registo ${registo}`);
    const go = page.getByRole("button", { name: "Go", exact: true });
    await go.waitFor({ timeout: 120_000 });
    await settle(page, 2000);
    const filtro = page.locator("[id$='smartFilterBar-filterItemControlA_-ConditionRecord-inner']");
    await filtro.fill(registo);
    await filtro.press("Enter");
    await settle(page, 1500);
    await go.click();
    await settle(page, 3000);

    // Confirma que a única linha é o PR00 deste material, antes de editar
    const linha = (await page.getByRole("row").nth(1).innerText()).replace(/\s+/g, " ");
    // O material aparece como "Nome (PERF…)" ou só "PERF…" se não tiver descrição em inglês
    if (!new RegExp(`(^|[\\s(])${codigo}([\\s)]|$)`).test(linha) || !linha.includes("(PR00)") || !linha.includes(registo)) {
      throw new Error("O registo filtrado não é o PR00 deste material: " + linha.slice(0, 200));
    }
    if ((await page.getByRole("row").nth(2).innerText()).trim()) throw new Error("O filtro devolveu mais do que um registo");

    passo(`Edit e mudar ${atual?.toFixed?.(2) ?? "?"} → ${preco.toFixed(2)} EUR`);
    await page.getByRole("button", { name: "Edit", exact: true }).click();
    emEdicao = true;
    // O valor é o primeiro campo da linha com o preço atual (os limites inferior/superior são
    // 0.00). A linha demora a passar a modo de edição: espera até o campo aparecer.
    const campos = page.getByRole("row").nth(1).locator("input:not([type=hidden])");
    const indiceDoValor = async () => {
      const valores = await campos.evaluateAll((els) => els.map((e) => e.value)).catch(() => []);
      return valores.findIndex((v) => Number(v.replace(/,/g, "")) === Number(atual) && Number(atual) > 0);
    };
    let i = -1;
    for (const fim = Date.now() + 90_000; i < 0 && Date.now() < fim; ) {
      await settle(page, 1500);
      i = await indiceDoValor();
    }
    if (i < 0) throw new Error(`Não encontrei o valor atual (${atual}) na linha em edição`);
    await campos.nth(i).fill(preco.toFixed(2));
    await campos.nth(i).press("Tab");
    await settle(page, 2000);
    await shot("editado");

    if (ensaio) {
      console.log("\n✔ Ensaio concluído: o novo valor está preenchido, mas não carrego em Save.");
      return { codigo, gravado: false };
    }

    passo("Carregar em Save");
    await page.getByRole("button", { name: "Save", exact: true }).first().click();
    await settle(page, 4000);
    const erro = page.getByRole("alertdialog");
    if (await erro.isVisible().catch(() => false)) throw new Error("SAP: " + (await erro.innerText()).replace(/\s+/g, " "));
    await page.getByRole("button", { name: "Save", exact: true }).first().waitFor({ state: "hidden", timeout: 60_000 }).catch(() => {});
    const depois = (await page.getByRole("row").nth(1).innerText().catch(() => "")).replace(/\s+/g, " ");
    await shot("gravado");
    if (!depois.includes(preco.toFixed(2)) || !/Released/.test(depois)) {
      throw new Error("Depois de gravar, a linha não mostra o novo valor Released: " + depois.slice(0, 200));
    }
    gravado = true;
    emEdicao = false;
    console.log(`\n✔ Preço PR00 de ${codigo} alterado para ${preco.toFixed(2)} EUR (Released).`);
    return { codigo, gravado: true };
  } catch (e) {
    await shot("erro");
    throw e;
  } finally {
    // Uma edição a meio deixa um rascunho, e enquanto existe o preço ativo deixa de
    // aparecer nas leituras: Cancel → Delete apaga-o
    if (emEdicao && !gravado) {
      passo("Cancelar e apagar o rascunho da edição");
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
