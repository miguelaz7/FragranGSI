import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { getCatalog, isInfoComplete, type AdminProduct } from "@/lib/catalog";
import { formatEur } from "@/lib/format";
import { AdminHeader, tableHead } from "@/components/admin/ui";
import { syncCatalogNow } from "../integracao/actions";
import { setFeatured, setVisible } from "./actions";

export const metadata: Metadata = { title: "Produtos" };

// Botões do cabeçalho: a cor vem à parte, para não haver duas cores de fundo na mesma classe
const button = "btn-lift flex h-11 cursor-pointer items-center rounded-full px-4.5 text-sm font-bold";
const badge = "rounded-full px-2.5 py-1 text-xs font-extrabold whitespace-nowrap";
const toggle = "btn-lift h-9 cursor-pointer whitespace-nowrap rounded-full border-2 px-3 text-xs font-bold";

export default function ProdutosPage() {
  return (
    <>
      <AdminHeader
        kicker="A loja lê do Moloni. O preço altera-se na ficha; sincronizar passa para o Moloni os produtos e as entradas de stock do SAP."
        title="Produtos"
      >
        <form action={syncCatalogNow}><button type="submit" className={`${button} bg-white`}>Sincronizar com o SAP</button></form>
        <Link href="/admin/produtos/novo" className={`${button} bg-ink text-white`}>Novo produto</Link>
      </AdminHeader>
      <Suspense fallback={<p className="text-sm text-muted">A ler produtos do SAP…</p>}>
        <ProductTable />
      </Suspense>
    </>
  );
}

type Row = { sapProduct: string; sap: AdminProduct | null; info: AdminProduct["info"] };

async function ProductTable() {
  await connection();
  let catalog: AdminProduct[];
  try {
    catalog = await getCatalog();
  } catch {
    return (
      <p className="rounded-3xl bg-erro-bg p-6 text-sm font-semibold text-erro">
        Não foi possível ler os produtos do SAP. Ver o <Link href="/admin/integracao?filtro=erros" className="underline">monitor de integração</Link>.
      </p>
    );
  }

  // Fichas criadas no backoffice para materiais que ainda não existem no SAP
  const sapCodes = new Set(catalog.map((p) => p.sapProduct));
  const waiting = await db.productInfo.findMany({ where: { sapProduct: { notIn: [...sapCodes] } } });

  const rows: Row[] = [
    ...catalog.map((p) => ({ sapProduct: p.sapProduct, sap: p, info: p.info })),
    ...waiting.map(({ sapProduct, ...info }) => ({ sapProduct, sap: null, info })),
  ];

  if (rows.length === 0) return <p className="text-sm text-muted">Ainda não há perfumes no SAP nem fichas criadas.</p>;

  return (
    <div className="overflow-x-auto rounded-3xl bg-white p-2">
      <table className="w-full min-w-[1060px] text-left text-sm">
        <thead className={tableHead}>
          <tr className="border-b-2 border-nevoa">
            {["Código SAP", "Nome (SAP)", "Preço", "Stock (Moloni)", "Entradas (SAP)", "Ficha da loja", "Destaque", "Na loja", ""].map((h) => (
              <th key={h} className="px-4 py-3 font-bold">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ sapProduct, sap, info }) => (
            <tr key={sapProduct} className="border-b-2 border-nevoa transition-colors last:border-0 hover:bg-[#F7F4FF]">
              <td className="px-4 py-3 font-mono text-[13px] font-bold">{sapProduct}</td>
              <td className="px-4 py-3 font-bold">{sap ? sap.name : <span className="text-muted">Ainda não existe no SAP</span>}</td>
              <td className="px-4 py-3">
                {sap?.price != null ? formatEur(sap.price) : sap ? <span className="text-erro">Sem preço PR00</span> : "—"}
              </td>
              <td className="px-4 py-3 tabular-nums">
                {!sap ? "—" : sap.stock <= 0 ? <span className="font-semibold text-erro">Esgotado</span> : sap.stockStatus === "low" ? <span className="font-semibold text-[#B45309]">{sap.stock} un.</span> : `${sap.stock} un.`}
              </td>
              <td className="px-4 py-3 tabular-nums text-muted">{sap ? `${sap.sapStock} un.` : "—"}</td>
              <td className="px-4 py-3">
                {isInfoComplete(info) ? (
                  <span className={`${badge} bg-entregue-bg text-entregue`}>Completa</span>
                ) : (
                  <span className={`${badge} bg-pendente-bg text-pendente`}>Por completar</span>
                )}
              </td>
              {/* Ações rápidas: um clique, sem abrir a ficha. Precisam da ficha (é lá que se guardam). */}
              <td className="px-4 py-3">
                {info ? (
                  <form action={setFeatured}>
                    <input type="hidden" name="sapProduct" value={sapProduct} />
                    <input type="hidden" name="featured" value={info.featured ? "0" : "1"} />
                    <button
                      type="submit"
                      aria-pressed={info.featured}
                      title={info.featured ? "Tirar da página inicial" : "Mostrar na página inicial"}
                      className={`${toggle} ${info.featured ? "border-ink bg-ink text-lima" : "border-linha text-muted"}`}
                    >
                      {info.featured ? "★ Em destaque" : "☆ Destacar"}
                    </button>
                  </form>
                ) : (
                  <span className="text-muted">—</span>
                )}
              </td>
              <td className="px-4 py-3">
                {info ? (
                  <form action={setVisible} className="flex items-center gap-2">
                    <input type="hidden" name="sapProduct" value={sapProduct} />
                    <input type="hidden" name="visible" value={info.visible ? "0" : "1"} />
                    <button
                      type="submit"
                      aria-pressed={info.visible}
                      title={info.visible ? "Esconder da loja (o material continua no SAP)" : "Voltar a mostrar na loja"}
                      className={`${toggle} ${info.visible ? "border-entregue-bg bg-entregue-bg text-entregue" : "border-linha text-muted"}`}
                    >
                      {info.visible ? "● Visível" : "○ Escondido"}
                    </button>
                    {!sap && <span className="text-xs text-muted">à espera do SAP</span>}
                    {sap && sap.price == null && info.visible && <span className="text-xs text-muted">fora da loja: sem preço</span>}
                  </form>
                ) : (
                  <span className="text-muted">{sap ? "Fora da loja (sem ficha)" : "—"}</span>
                )}
              </td>
              <td className="px-4 py-3 text-right">
                <Link href={`/admin/produtos/${encodeURIComponent(sapProduct)}`} className="btn-lift inline-flex h-9 items-center rounded-full bg-nevoa px-4 text-[13px] font-bold">
                  {info ? "Editar" : "Criar ficha"}
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
