import type { Metadata } from "next";
import Link from "next/link";
import { ProductForm } from "@/components/admin/ProductForm";

export const metadata: Metadata = { title: "Novo produto" };

// Novo produto: guarda a ficha da loja e cria no SAP o material, o preço e o stock
// inicial, e no Moloni o artigo.
export default function NovoProdutoPage() {
  return (
    <>
      <div className="flex flex-col gap-1">
        <Link href="/admin/produtos" className="inline-flex min-h-11 items-center self-start text-sm font-bold text-link hover:underline">← Produtos</Link>
        <h1 className="font-display text-[40px] leading-tight font-extrabold tracking-[-0.04em]">Novo produto</h1>
        <span className="max-w-[640px] text-sm text-muted">
          Preenche a ficha da loja, o preço e o stock inicial. O material, o preço e a entrada de stock são criados no SAP
          e copiados para o artigo no Moloni; o perfume aparece na loja quando tiver preço.
        </span>
      </div>
      <section className="rounded-3xl bg-white p-6">
        <ProductForm mode="novo" />
      </section>
    </>
  );
}
