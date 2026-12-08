import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { getCatalog } from "@/lib/catalog";
import { formatEur } from "@/lib/format";
import { ProductForm } from "@/components/admin/ProductForm";
import { PriceForm } from "@/components/admin/PriceForm";
import { DiscountForm } from "@/components/admin/DiscountForm";
import { StockForm } from "@/components/admin/StockForm";
import { SapSteps } from "@/components/admin/SapSteps";
import { setVisible } from "../actions";

export const metadata: Metadata = { title: "Produto" };

const card = "flex flex-col gap-3 rounded-3xl bg-white p-6";

export default function ProdutoAdminPage({ params, searchParams }: PageProps<"/admin/produtos/[codigo]">) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">A carregar…</p>}>
      <Product params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Product({ params, searchParams }: Pick<PageProps<"/admin/produtos/[codigo]">, "params" | "searchParams">) {
  await connection();
  const sapProduct = decodeURIComponent((await params).codigo);
  const { criado } = await searchParams;
  const created = criado === "1"; // o robô (RPA) está a criar no SAP, em segundo plano

  // Dados SAP: se o SAP falhar, ainda se consegue editar a ficha local
  let sap = null;
  let sapError = false;
  try {
    sap = (await getCatalog()).find((p) => p.sapProduct === sapProduct) ?? null;
  } catch {
    sapError = true;
  }
  const info = await db.productInfo.findUnique({ where: { sapProduct } });
  if (!sap && !info && !sapError) notFound();

  return (
    <>
      <div className="flex flex-col gap-1">
        <Link href="/admin/produtos" className="inline-flex min-h-11 items-center self-start text-sm font-bold text-link hover:underline">← Produtos</Link>
        <h1 className="font-display text-[40px] leading-tight font-extrabold tracking-[-0.04em]">{sap?.name ?? sapProduct}</h1>
        <span className="text-sm text-muted">Material SAP {sapProduct}</span>
      </div>

      {created && (
        <p role="status" className="rounded-[20px] bg-entregue-bg p-4 text-sm font-semibold text-entregue">
          Ficha guardada. O robô (RPA) está a criar no SAP Fiori o material, o preço e o stock; demora alguns
          minutos. Acompanha no{" "}
          <Link href="/admin/integracao" className="underline">monitor de integração</Link> e volta a abrir esta página no fim.
        </p>
      )}

      <section className={card}>
        <h2 className="font-display text-xl font-extrabold">Dados do SAP <span className="font-sans text-sm font-normal text-muted">(o preço e as entradas de stock gravam-se no SAP, de onde a loja lê)</span></h2>
        {sapError ? (
          <p className="text-sm text-erro">Não foi possível ler o SAP agora. Ver o monitor de integração.</p>
        ) : sap ? (
          <>
          <dl className="grid grid-cols-[repeat(auto-fit,minmax(160px,1fr))] gap-4 text-sm">
            <div><dt className="text-muted">Nome</dt><dd className="font-display text-xl font-extrabold">{sap.name}</dd></div>
            <div><dt className="text-muted">Preço de venda (com IVA)</dt><dd className="font-display text-xl font-extrabold">{sap.price != null ? formatEur(sap.price) : "Sem preço"}</dd>
              {sap.discount && sap.listPrice != null && (
                <dd className="text-xs font-semibold text-violeta">
                  Desconto K004 de {sap.discount.pct}% (sem ele: {formatEur(sap.listPrice)}){sap.discount.until && ` até ${sap.discount.until.split("-").reverse().join("/")}`}
                </dd>
              )}</div>
            <div><dt className="text-muted">PR00 no SAP (sem IVA)</dt><dd className="font-display text-xl font-extrabold">{sap.netPrice != null ? formatEur(sap.netPrice) : "—"}</dd></div>
            <div><dt className="text-muted">Stock (SAP)</dt><dd className="font-display text-xl font-extrabold">{sap.stock} un.</dd></div>
          </dl>
          {/* O formulário altera o PR00: parte do preço sem o desconto */}
          <PriceForm sapProduct={sapProduct} price={sap.listPrice ?? sap.price} />
          <DiscountForm sapProduct={sapProduct} current={sap.discount} hasPrice={sap.netPrice != null} />
          <StockForm sapProduct={sapProduct} />
          </>
        ) : (
          <p className="text-sm text-muted">Este material ainda não existe no SAP (ou ainda não foi sincronizado).</p>
        )}
      </section>

      {!sapError && (
        <SapSteps sapProduct={sapProduct} missing={{ material: !sap }} />
      )}

      <section className={card}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-xl font-extrabold">Ficha da loja</h2>
          {info && (
            <form action={setVisible}>
              <input type="hidden" name="sapProduct" value={sapProduct} />
              <input type="hidden" name="visible" value={info.visible ? "0" : "1"} />
              <button type="submit" className={`btn-lift h-10 cursor-pointer rounded-full border-2 px-4 text-[13px] font-bold ${info.visible ? "border-erro text-erro hover:bg-erro-bg" : "border-em-stock text-entregue hover:bg-entregue-bg"}`}>
                {info.visible ? "Esconder da loja" : "Voltar a mostrar na loja"}
              </button>
            </form>
          )}
        </div>
        {info && !info.visible && (
          <p className="text-sm text-muted">Escondido: não aparece no catálogo nem pode ser comprado. O material continua no SAP.</p>
        )}
        <ProductForm mode="editar" sapProduct={sapProduct} info={info} />
      </section>
    </>
  );
}
