// RPA: clientes (parceiros de negócios, pessoa) no SAP pela app Fiori "Manage Customer
// Master Data", sem OData.
// Criar = copiar o cliente modelo (MODELO_CLIENTE), que já está pronto para vender: funções
// FLCU01 (vendas) e FLCU00 (contabilidade), empresa DE00 com conta de reconciliação, áreas
// de vendas DS00/WH/BI e DS00/WH/AS com IVA, pagamento e Incoterms (ver CLAUDE.md → Vendas).
// Passos: abrir o modelo → Copy → diálogo "Select Organizational Data to Copy" (empresa e
// áreas de vendas marcadas) → OK abre o rascunho → trocar nome e morada → Create. O nº do
// parceiro lê-se do endereço da página depois de ativar.
import { openFiori, screenshots, settle, passo } from "./fiori.mjs";

// Cliente "Cliente Teste RPA", configurado à mão no Fiori a 28/11 para o teste de vendas
const MODELO_CLIENTE = process.env.SAP_CUSTOMER_TEMPLATE ?? "1003916";

const fichaDoCliente = (bp) =>
  `Customer-manage&/C_BusinessPartnerCustomer(BusinessPartner='${bp}',DraftUUID=guid'00000000-0000-0000-0000-000000000000',IsActiveEntity=true)`;

/** O SAP exige apelido: a última palavra do nome é o apelido, o resto o nome próprio. */
export function splitName(name) {
  const words = name.trim().split(/\s+/);
  const lastName = words.pop();
  return { firstName: words.join(" "), lastName };
}

function validar({ nome, morada, codigoPostal, cidade }) {
  if (!nome?.trim() || nome.length > 80) throw new Error("Nome do cliente em falta ou demasiado longo");
  if (!/^\d{4}-\d{3}$/.test(codigoPostal ?? "")) throw new Error("Código postal tem de ser 0000-000");
  if (!morada?.trim() || !cidade?.trim()) throw new Error("Morada e cidade são obrigatórias");
}

/** Num rascunho aberto (cópia ou edição): escreve o nome e a morada padrão. */
async function preencherNomeMorada(page, { nome, morada, codigoPostal, cidade }) {
  const { firstName, lastName } = splitName(nome);
  // IDs estáveis da ficha (Fiori elements): grupo Basic2 (nome) e stdaddress1 (morada padrão)
  const escrever = async (sufixo, valor) => {
    const campo = page.locator(`[id$='${sufixo}::Field-input-inner']`).first();
    await campo.fill(valor);
    await campo.press("Tab");
    await settle(page, 600);
  };
  await escrever("Basic2::FirstName", firstName);
  await escrever("Basic2::LastName", lastName);
  // A secção da morada só é carregada quando se vai até ela (botão "Address" da barra)
  await page.getByRole("button", { name: /^Address/ }).first().click();
  await settle(page, 2000);
  const submenu = page.getByRole("menuitem").first();
  if (await submenu.isVisible().catch(() => false)) await submenu.click();
  await page.locator("[id$='stdaddress1::to_BusinessPartnerAddrFilter::CustomerSupplierStreetName::Field-input-inner']").first().waitFor({ timeout: 60_000 });
  // A morada da loja é uma linha só: vai toda para a rua (o nº da porta fica vazio)
  await escrever("stdaddress1::to_BusinessPartnerAddrFilter::CustomerSupplierStreetName", morada.trim());
  await escrever("stdaddress1::to_BusinessPartnerAddrFilter::PostalCode", codigoPostal);
  await escrever("stdaddress1::to_BusinessPartnerAddrFilter::CustomerSupplierCityName", cidade.trim());
  await settle(page, 1500);
}

/** Descarta o rascunho aberto (Discard Draft → Discard). */
async function descartar(page) {
  passo("Descartar o rascunho");
  await page.getByRole("button", { name: "Discard Draft" }).click().catch(() => {});
  await settle(page, 1500);
  const confirmar = page.getByRole("button", { name: /^Discard$/ });
  if (await confirmar.isVisible().catch(() => false)) await confirmar.click();
  await settle(page, 3000);
}

/**
 * Cria e ativa o cliente, copiado do modelo. Devolve { businessPartner }.
 * `ensaio`: preenche tudo no rascunho, mas descarta-o em vez de ativar.
 */
export async function criarCliente({ nome, morada, codigoPostal, cidade, ensaio = false, visivel = false }) {
  validar({ nome, morada, codigoPostal, cidade });

  const { browser, page } = await openFiori(fichaDoCliente(MODELO_CLIENTE), { visivel });
  // O ecrã mostra dados pessoais: sem screenshots, salvo com RPA_SCREENSHOTS=1
  const shot = screenshots(page, `cliente-${Date.now()}`, { pessoal: true });
  let rascunhoAberto = false;

  try {
    passo(`Abrir o cliente modelo ${MODELO_CLIENTE} e carregar em Copy`);
    // O Copy do cabeçalho do objeto. As tabelas (moradas, etc.) também têm um "Copy", com
    // "LineItem" no id; com o SAP lento podem aparecer primeiro, e o da morada está desligado.
    const copiar = page.getByRole("button", { name: "Copy", exact: true }).and(page.locator(":not([id*='LineItem'])")).first();
    await copiar.waitFor({ timeout: 120_000 });
    await settle(page, 2500);
    await copiar.click({ timeout: 120_000 });

    passo("Copiar a empresa e as áreas de vendas do modelo");
    const dialogo = page.getByRole("dialog").filter({ hasText: "Select Organizational Data to Copy" });
    await dialogo.waitFor({ timeout: 60_000 });
    await settle(page, 1500);
    const texto = (await dialogo.innerText()).replace(/\s+/g, " ");
    // O modelo tem 1 empresa (DE00) e 2 áreas de vendas (BI e AS), todas marcadas por defeito
    if (!/Company Code 1 item selected/.test(texto) || !/Sales Organization 2 items selected/.test(texto)) {
      throw new Error("O diálogo de cópia não propõe a empresa e as duas áreas de vendas: " + texto.slice(0, 200));
    }
    await dialogo.getByRole("button", { name: "OK", exact: true }).click();

    // O OK cria o rascunho (cópia do modelo) em edição
    await page.getByRole("button", { name: "Discard Draft" }).waitFor({ timeout: 120_000 });
    rascunhoAberto = true;
    await settle(page, 3000);
    const erro = page.getByRole("alertdialog");
    if (await erro.isVisible().catch(() => false)) throw new Error("SAP: " + (await erro.innerText()).replace(/\s+/g, " "));

    passo("Trocar o nome e a morada");
    await preencherNomeMorada(page, { nome, morada, codigoPostal, cidade });
    await shot("rascunho");

    if (ensaio) {
      console.log("\n✔ Ensaio concluído: o rascunho está preenchido, mas não carrego em Create.");
      return { businessPartner: null };
    }

    passo("Carregar em Create (ativa o parceiro no SAP)");
    // Botão "Create" do rodapé (id ...--activate), não confundir com os "Create" das tabelas
    await page.locator("[id$='C_BusinessPartnerCustomer--activate']").click();
    // Depois de ativar, o endereço passa a ter o nº do parceiro novo
    await page.waitForURL(/BusinessPartner='\d+'.*IsActiveEntity=true/, { timeout: 180_000 }).catch(async () => {
      const msg = page.getByRole("alertdialog").or(page.getByRole("dialog"));
      const t = (await msg.first().innerText().catch(() => "")).replace(/\s+/g, " ");
      throw new Error("O SAP não ativou o cliente" + (t ? `: ${t.slice(0, 300)}` : ""));
    });
    rascunhoAberto = false;
    const businessPartner = page.url().match(/BusinessPartner='(\d+)'/)[1];
    if (businessPartner === MODELO_CLIENTE) throw new Error("O endereço ainda aponta para o modelo: a cópia não foi criada");
    await settle(page, 2000);
    await shot("ativo");
    console.log(`\n✔ Cliente ativo no SAP: parceiro ${businessPartner}.`);
    return { businessPartner };
  } catch (e) {
    await shot("erro");
    throw e;
  } finally {
    // No ensaio, ou se algo falhou, descartar o rascunho para não deixar lixo no SAP
    if (rascunhoAberto) await descartar(page);
    await browser.close();
  }
}

/**
 * Altera o nome e a morada de um parceiro ativo: abre-o → Edit → campos → Save.
 * O email e o NIF não vão para o SAP. Se falhar, descarta a edição e o parceiro fica
 * como estava. `ensaio`: preenche mas descarta em vez de gravar.
 */
export async function alterarCliente({ businessPartner, nome, morada, codigoPostal, cidade, ensaio = false, visivel = false }) {
  if (!/^\d{1,10}$/.test(businessPartner ?? "")) throw new Error("Nº de parceiro inválido");
  if (businessPartner === MODELO_CLIENTE) throw new Error("O cliente modelo não se altera pela loja");
  validar({ nome, morada, codigoPostal, cidade });

  const { browser, page } = await openFiori(fichaDoCliente(businessPartner), { visivel });
  const shot = screenshots(page, `cliente-${businessPartner}`, { pessoal: true });
  let emEdicao = false;

  try {
    passo(`Abrir o parceiro ${businessPartner} e carregar em Edit`);
    const editar = page.getByRole("button", { name: "Edit", exact: true }).first();
    await editar.waitFor({ timeout: 120_000 });
    await settle(page, 2000);
    await editar.click();
    await page.getByRole("button", { name: "Discard Draft" }).waitFor({ timeout: 120_000 });
    emEdicao = true;
    await settle(page, 3000);

    passo("Mudar o nome e a morada");
    await preencherNomeMorada(page, { nome, morada, codigoPostal, cidade });
    await shot("editado");

    if (ensaio) {
      console.log("\n✔ Ensaio concluído: os campos estão alterados, mas não carrego em Save.");
      return { businessPartner, gravado: false };
    }

    passo("Carregar em Save");
    await page.locator("[id$='C_BusinessPartnerCustomer--activate']").click();
    // Gravado = o rascunho desaparece e volta o botão Edit
    await page.getByRole("button", { name: "Edit", exact: true }).first().waitFor({ timeout: 180_000 }).catch(async () => {
      const msg = page.getByRole("alertdialog").or(page.getByRole("dialog"));
      const t = (await msg.first().innerText().catch(() => "")).replace(/\s+/g, " ");
      throw new Error("O SAP não gravou a alteração" + (t ? `: ${t.slice(0, 300)}` : ""));
    });
    emEdicao = false;
    await settle(page, 2000);
    await shot("gravado");
    console.log(`\n✔ Parceiro ${businessPartner} alterado no SAP.`);
    return { businessPartner, gravado: true };
  } catch (e) {
    await shot("erro");
    throw e;
  } finally {
    if (emEdicao) await descartar(page);
    await browser.close();
  }
}
