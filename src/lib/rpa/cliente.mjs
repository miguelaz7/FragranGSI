// RPA: cria um cliente (parceiro de negócios, pessoa) no SAP pela app Fiori
// "Manage Customer Master Data", sem OData. Passos manuais: Create → Person → diálogo
// "Create Person" (agrupamento 0001, função FLCU01, nome, apelido, morada, país, idioma)
// → OK (abre o rascunho "New Customer") → Create no rodapé (ativa). O nº do parceiro
// lê-se do endereço da página depois de ativar.
import { openFiori, screenshots, settle, passo } from "./fiori.mjs";

const GROUPING = "0001"; // numeração interna, igual aos clientes dos outros grupos
const ROLE = "FLCU01"; // cliente (vendas)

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

/**
 * Cria e ativa o cliente. Devolve { businessPartner }.
 * `ensaio`: preenche tudo e abre o rascunho, mas descarta-o em vez de ativar.
 */
export async function criarCliente({ nome, morada, codigoPostal, cidade, ensaio = false, visivel = false }) {
  validar({ nome, morada, codigoPostal, cidade });
  const { firstName, lastName } = splitName(nome);

  const { browser, page } = await openFiori("Customer-manage", { visivel });
  // O ecrã mostra dados pessoais: sem screenshots, salvo com RPA_SCREENSHOTS=1
  const shot = screenshots(page, `cliente-${Date.now()}`, { pessoal: true });
  let rascunhoAberto = false;

  try {
    passo("Abrir Manage Customer Master Data → Create → Person");
    const criar = page.getByRole("button", { name: "Create", exact: true }).first();
    await criar.waitFor({ timeout: 120_000 });
    await settle(page, 2000);
    await criar.click();
    await page.getByRole("button", { name: "Person", exact: true }).click();

    passo("Preencher o diálogo Create Person");
    const dialogo = page.getByRole("dialog").filter({ hasText: "Create Person" });
    await dialogo.waitFor({ timeout: 60_000 });
    await settle(page, 1500);
    const escrever = async (id, valor) => {
      const campo = dialogo.locator(`[id$='${id}-input-inner']`);
      await campo.fill(valor);
      await campo.press("Tab");
      await settle(page, 600);
    };
    await escrever("header::BusinessPartnerGrouping", GROUPING);
    await escrever("header::BusinessPartnerRoleForEdit", ROLE);
    await escrever("header::FirstName", firstName);
    await escrever("header::LastName", lastName);
    // A morada da loja é uma linha só: vai toda para a rua (o nº da porta fica vazio).
    // Os campos CustomerSupplier... são os que o SAP guarda ao ativar
    await escrever("CustomerSupplierStreetName", morada.trim());
    await escrever("header::PostalCode", codigoPostal);
    await escrever("CustomerSupplierCityName", cidade.trim());
    await escrever("header::Country", "PT");
    await escrever("CorrespondenceLanguage", "PT");
    await settle(page, 1500);
    await shot("dialogo");
    await dialogo.getByRole("button", { name: "OK", exact: true }).click();

    // O OK cria o rascunho e abre a ficha "New Customer" em edição
    await page.getByRole("button", { name: "Discard Draft" }).waitFor({ timeout: 120_000 });
    rascunhoAberto = true;
    await settle(page, 3000);
    const erro = page.getByRole("alertdialog");
    if (await erro.isVisible().catch(() => false)) throw new Error("SAP: " + (await erro.innerText()).replace(/\s+/g, " "));
    await shot("rascunho");

    if (ensaio) {
      console.log("\n✔ Ensaio concluído: o rascunho está preenchido, mas não carrego em Create.");
      return { businessPartner: null };
    }

    passo("Carregar em Create (ativa o parceiro no SAP)");
    // Botão "Create" do rodapé (id ...--activate), não confundir com os "Create" das tabelas
    await page.locator("[id$='C_BusinessPartnerCustomer--activate']").click();
    // Depois de ativar, o endereço passa a ter o nº do parceiro
    await page.waitForURL(/BusinessPartner='\d+'.*IsActiveEntity=true/, { timeout: 180_000 }).catch(async () => {
      const msg = page.getByRole("alertdialog").or(page.getByRole("dialog"));
      const texto = (await msg.first().innerText().catch(() => "")).replace(/\s+/g, " ");
      throw new Error("O SAP não ativou o cliente" + (texto ? `: ${texto.slice(0, 300)}` : ""));
    });
    rascunhoAberto = false;
    const businessPartner = page.url().match(/BusinessPartner='(\d+)'/)[1];
    await settle(page, 2000);
    await shot("ativo");
    console.log(`\n✔ Cliente ativo no SAP: parceiro ${businessPartner}.`);
    return { businessPartner };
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
    }
    await browser.close();
  }
}

/**
 * Altera o nome e a morada de um parceiro ativo: abre-o → Edit → campos → Save.
 * O email e o NIF não vão para o SAP (como antes). Se falhar, descarta a edição e o
 * parceiro fica como estava. `ensaio`: preenche mas descarta em vez de gravar.
 */
export async function alterarCliente({ businessPartner, nome, morada, codigoPostal, cidade, ensaio = false, visivel = false }) {
  if (!/^\d{1,10}$/.test(businessPartner ?? "")) throw new Error("Nº de parceiro inválido");
  validar({ nome, morada, codigoPostal, cidade });
  const { firstName, lastName } = splitName(nome);

  const { browser, page } = await openFiori(
    `Customer-manage&/C_BusinessPartnerCustomer(BusinessPartner='${businessPartner}',DraftUUID=guid'00000000-0000-0000-0000-000000000000',IsActiveEntity=true)`,
    { visivel },
  );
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
    await escrever("stdaddress1::to_BusinessPartnerAddrFilter::CustomerSupplierStreetName", morada.trim());
    await escrever("stdaddress1::to_BusinessPartnerAddrFilter::PostalCode", codigoPostal);
    await escrever("stdaddress1::to_BusinessPartnerAddrFilter::CustomerSupplierCityName", cidade.trim());
    await settle(page, 1500);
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
      const texto = (await msg.first().innerText().catch(() => "")).replace(/\s+/g, " ");
      throw new Error("O SAP não gravou a alteração" + (texto ? `: ${texto.slice(0, 300)}` : ""));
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
    if (emEdicao) {
      passo("Descartar a edição");
      await page.getByRole("button", { name: "Discard Draft" }).click().catch(() => {});
      await settle(page, 1500);
      const confirmar = page.getByRole("button", { name: /^Discard$/ });
      if (await confirmar.isVisible().catch(() => false)) await confirmar.click();
      await settle(page, 3000);
    }
    await browser.close();
  }
}
