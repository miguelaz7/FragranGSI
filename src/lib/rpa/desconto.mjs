// RPA: desconto (promoção) de um perfume, condição K004 "Material", na app Fiori
// "Manage Prices - Sales". Neste sistema a K004 é um valor por unidade (cálculo
// "Quantity"), negativo: −5,21 EUR por 1 EA. Não aceita %: a app converte antes.
// - criarDesconto: Create → K004 / tabela 304 → DS00 / WH / material → válido de hoje até
//   `ate` → valor → Save (fica Released), como o PR00 em preco.mjs.
// - alterarDesconto: filtro pelo nº do registo → Edit (sem selecionar linhas) → novo valor
//   e/ou nova data de fim → Save, como em alterar-preco.mjs. Terminar uma promoção = valor 0
//   (a loja ignora descontos a 0; o registo fica para a próxima promoção).
import { assertCodigo, openFiori, screenshots, settle, passo } from "./fiori.mjs";

const ORG_VENDAS = "DS00";
const CANAL = "WH";

/** "2026-12-13" (ou null = sem fim) → "12/13/2026", o formato da interface em inglês. */
function dataSap(iso) {
  if (!iso) return "12/31/9999";
  const [y, m, d] = iso.split("-");
  return `${m}/${d}/${y}`;
}

function validarValor(valor) {
  if (!(Number.isFinite(valor) && valor <= 0 && valor > -99_999)) throw new Error("Valor do desconto inválido (tem de ser ≤ 0)");
}

/** Cancel → Delete: apaga o rascunho que a app criou (senão esconde o registo nas leituras). */
async function cancelarRascunho(page, shot) {
  passo("Cancelar e apagar o rascunho");
  await page.getByRole("button", { name: "Cancel", exact: true }).first().click().catch(() => {});
  const apagar = page.getByRole("alertdialog").getByRole("button", { name: "Delete", exact: true });
  await apagar.waitFor({ timeout: 30_000 }).catch(() => {});
  if (await apagar.isVisible().catch(() => false)) await apagar.click();
  await settle(page, 3000);
  await shot("cancelado");
}

async function gravar(page, shot, confirmar) {
  passo("Carregar em Save");
  await page.getByRole("button", { name: "Save", exact: true }).first().click();
  await settle(page, 4000);
  const erro = page.getByRole("alertdialog");
  if (await erro.isVisible().catch(() => false)) throw new Error("SAP: " + (await erro.innerText()).replace(/\s+/g, " "));
  await page.getByRole("button", { name: "Save", exact: true }).first().waitFor({ state: "hidden", timeout: 60_000 }).catch(() => {});
  const linha = (await page.getByRole("row").nth(1).innerText().catch(() => "")).replace(/\s+/g, " ");
  await shot("gravado");
  if (!/Released/.test(linha) || !confirmar(linha)) throw new Error("Depois de gravar, a linha não ficou como pedido: " + linha.slice(0, 200));
}

/**
 * Cria a K004 de `codigo`: `valor` EUR por unidade (negativo), de hoje até `ate` ("AAAA-MM-DD" ou null).
 * @param {{ codigo: string, valor: number, ate?: string | null, ensaio?: boolean, visivel?: boolean }} opcoes
 */
export async function criarDesconto({ codigo, valor, ate = null, ensaio = false, visivel = false }) {
  assertCodigo(codigo);
  validarValor(valor);
  if (valor === 0) throw new Error("Um desconto novo não pode ser 0");

  const hoje = new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Berlin", month: "2-digit", day: "2-digit", year: "numeric" }).format(new Date());
  const { browser, page } = await openFiori("PricesInSales-manage", { visivel });
  const shot = screenshots(page, `${codigo}-desconto`);
  let gravado = false;

  try {
    passo("Abrir Manage Prices - Sales e carregar em Create");
    const criar = page.getByRole("button", { name: "Create", exact: true }).first();
    await criar.waitFor({ timeout: 120_000 });
    await settle(page, 2000);
    await criar.click();
    await settle(page, 2000);

    const linha = page.getByRole("row").nth(1);
    const campo = (i) => linha.locator("input:not([type=hidden])").nth(i);
    const escrever = async (i, v) => {
      await campo(i).fill(String(v));
      await campo(i).press("Tab");
      await settle(page, 800);
    };

    passo("Tipo de condição K004 e tabela 304 (org. vendas / canal / produto)");
    await escrever(0, "K004");
    await escrever(1, "304");
    await settle(page, 2000);
    const colunas = (await page.getByRole("columnheader").allInnerTexts()).map((t) => t.trim()).filter(Boolean);
    const esperadas = ["Condition Type", "Condition Table", "Sales Organization", "Distribution Channel", "Product", "Valid From", "Valid To", "Condition Amount or Ratio"];
    if (esperadas.some((c, i) => colunas[i] !== c)) throw new Error("Colunas inesperadas: " + colunas.slice(0, 8).join(", "));

    passo(`Preencher ${ORG_VENDAS} / ${CANAL} / ${codigo}, de ${hoje} a ${dataSap(ate)}, ${valor.toFixed(2)} EUR por 1 EA`);
    await escrever(2, ORG_VENDAS);
    await escrever(3, CANAL);
    await escrever(4, codigo);
    await escrever(5, hoje);
    await escrever(6, dataSap(ate));
    await escrever(7, valor.toFixed(2));
    await escrever(8, "EUR");
    await escrever(10, "EA");
    await settle(page, 2000);
    await shot("preenchido");

    const valores = await linha.locator("input:not([type=hidden])").evaluateAll((els) => els.slice(0, 11).map((e) => e.value));
    console.log("  linha:", valores.join(" | "));
    if (valores[0] !== "K004" || valores[2] !== ORG_VENDAS || valores[3] !== CANAL || valores[4] !== codigo || valores[8] !== "EUR") {
      throw new Error("A linha não ficou com os valores pedidos");
    }
    if (Number(valores[7].replace(/,/g, "")) !== Number(valor.toFixed(2))) throw new Error(`O valor ficou ${valores[7]} em vez de ${valor.toFixed(2)}`);

    if (ensaio) {
      console.log("\n✔ Ensaio concluído: o desconto está preenchido, mas não carrego em Save.");
      return { codigo, gravado: false };
    }

    await gravar(page, shot, (l) => l.includes("K004"));
    gravado = true;
    console.log(`\n✔ Desconto K004 de ${codigo}: ${valor.toFixed(2)} EUR até ${dataSap(ate)} (Released).`);
    return { codigo, gravado: true };
  } catch (e) {
    await shot("erro");
    throw e;
  } finally {
    if (!gravado) await cancelarRascunho(page, shot);
    await browser.close();
  }
}

/**
 * Altera a K004 `registo` de `codigo`: valor de `atual` para `valor` (0 = terminar) e,
 * se `ate` vier (undefined = não mexe), a data de fim ("AAAA-MM-DD", ou null = sem fim).
 * @param {{ codigo: string, registo: string, atual: number, valor: number, ate?: string | null, ensaio?: boolean, visivel?: boolean }} opcoes
 */
export async function alterarDesconto({ codigo, registo, atual, valor, ate, ensaio = false, visivel = false }) {
  assertCodigo(codigo);
  if (!/^\d{1,10}$/.test(registo ?? "")) throw new Error("Nº do registo de condição inválido");
  validarValor(valor);

  const { browser, page } = await openFiori("PricesInSales-manage", { visivel });
  const shot = screenshots(page, `${codigo}-alterar-desconto`);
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

    const linha = (await page.getByRole("row").nth(1).innerText()).replace(/\s+/g, " ");
    if (!new RegExp(`(^|[\\s(])${codigo}([\\s)]|$)`).test(linha) || !linha.includes("(K004)") || !linha.includes(registo)) {
      throw new Error("O registo filtrado não é a K004 deste material: " + linha.slice(0, 200));
    }
    if ((await page.getByRole("row").nth(2).innerText()).trim()) throw new Error("O filtro devolveu mais do que um registo");

    passo(`Edit: ${Number(atual).toFixed(2)} → ${valor.toFixed(2)} EUR${ate !== undefined ? `, até ${dataSap(ate)}` : ""}`);
    await page.getByRole("button", { name: "Edit", exact: true }).click();
    emEdicao = true;
    const campos = page.getByRole("row").nth(1).locator("input:not([type=hidden])");
    const lerCampos = () => campos.evaluateAll((els) => els.map((e) => e.value)).catch(() => []);
    // Na linha em edição: as datas (de / até) e, a seguir, o valor (depois vêm os limites,
    // 0.00). A linha demora a passar a edição e, no início, o primeiro número depois das
    // datas é a quantidade por unidade ("1", antes de o valor aparecer). Por isso espera até
    // o primeiro número depois das datas ser o valor atual (−3.00; 0 depois de "terminar").
    const ehData = (v) => /^\d{2}\/\d{2}\/\d{4}$/.test(v);
    const numero = (v) => (v.trim() !== "" && !ehData(v) && Number.isFinite(Number(v.replace(/,/g, ""))) ? Number(v.replace(/,/g, "")) : null);
    const localizar = (vs) => {
      const datas = vs.map((v, i) => (ehData(v) ? i : -1)).filter((i) => i >= 0);
      const iAte = datas.length ? datas[datas.length - 1] : -1;
      const i = iAte < 0 ? -1 : vs.findIndex((v, j) => j > iAte && numero(v) !== null);
      return { iAte, iValor: i >= 0 && numero(vs[i]) === Number(atual) ? i : -1 };
    };
    let pos = { iAte: -1, iValor: -1 };
    let valores = [];
    for (const fim = Date.now() + 90_000; Date.now() < fim; ) {
      await settle(page, 1500);
      valores = await lerCampos();
      pos = localizar(valores);
      if (pos.iAte >= 0 && pos.iValor >= 0) break;
    }
    const { iAte, iValor } = pos;
    if (iValor < 0 || numero(valores[iValor]) !== Number(atual)) {
      throw new Error(`Não encontrei o valor atual (${atual}) a seguir às datas: ` + valores.filter((v) => v.trim()).join(" | "));
    }

    if (ate !== undefined) {
      if (iAte < 0) throw new Error("Não encontrei o campo Valid To: " + valores.join(" | "));
      await campos.nth(iAte).fill(dataSap(ate));
      await campos.nth(iAte).press("Tab");
      await settle(page, 1000);
    }
    await campos.nth(iValor).fill(valor.toFixed(2));
    await campos.nth(iValor).press("Tab");
    await settle(page, 2000);
    console.log("  linha:", (await lerCampos()).join(" | "));
    await shot("editado");

    if (ensaio) {
      console.log("\n✔ Ensaio concluído: o desconto está alterado, mas não carrego em Save.");
      return { codigo, gravado: false };
    }

    await gravar(page, shot, (l) => l.includes(valor.toFixed(2)) || l.includes(valor.toLocaleString("en-US", { minimumFractionDigits: 2 })));
    gravado = true;
    emEdicao = false;
    console.log(`\n✔ Desconto K004 de ${codigo} alterado para ${valor.toFixed(2)} EUR (Released).`);
    return { codigo, gravado: true };
  } catch (e) {
    await shot("erro");
    throw e;
  } finally {
    if (emEdicao && !gravado) await cancelarRascunho(page, shot);
    await browser.close();
  }
}
