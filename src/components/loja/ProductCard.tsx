import Link from "next/link";
import type { ReactNode } from "react";
import { formatEur } from "@/lib/format";
import type { CatalogProduct } from "@/lib/catalog";
import { bottleFor, familyStyle, shortNotes } from "@/lib/design";
import { Bottle } from "@/components/ui/Bottle";
import { StockBadge } from "@/components/ui/Pill";
import { QuickAdd } from "./QuickAdd";

// Cartão de produto: nome, preço e stock vêm do catálogo da loja (Moloni, copiado
// do SAP); família e notas vêm da ficha local. A cor do fundo e do frasco segue a
// família; sem ficha, fica névoa/violeta.
export function ProductCard({ product, badge }: { product: CatalogProduct; badge?: ReactNode }) {
  const { info } = product;
  const style = familyStyle(info?.family);
  const bottle = bottleFor(product.sapProduct, info?.family);
  const href = `/produto/${encodeURIComponent(product.sapProduct)}`;
  const out = product.stockStatus === "out";

  return (
    <article className={`lift flex flex-col gap-2.5 rounded-card p-3 ${style.tintClass}`}>
      {/* O nome já é um link: a imagem fica fora da ordem do Tab para não repetir */}
      <Link href={href} tabIndex={-1} aria-hidden className="relative flex h-[250px] items-end justify-center">
        <span className="absolute top-1.5 left-1.5">
          {badge ?? <StockBadge status={product.stockStatus} />}
        </span>
        <Bottle {...bottle} className={`mb-1.5 ${out ? "opacity-55" : ""}`} />
      </Link>
      <div className="flex flex-col gap-1 rounded-[20px] bg-white p-4">
        {info && <span className="text-xs font-bold tracking-[0.08em] text-muted uppercase">{info.family}</span>}
        <Link href={href} className="font-display text-[22px] font-extrabold tracking-[-0.02em] hover:text-violeta">
          {product.name}
        </Link>
        {info && <span className="text-[13px] text-muted">{shortNotes(info)}</span>}
        <div className="mt-2.5 flex min-h-11 items-center justify-between gap-3">
          <span className="text-[19px] font-extrabold">
            {product.price !== null ? formatEur(product.price) : <span className="text-sm font-normal text-muted">Preço indisponível</span>}
          </span>
          {out ? (
            // TODO: "Avisa-me" ainda não existe (aviso de reposição); por agora abre o produto
            <Link href={href} className="btn-lift inline-flex h-11 items-center rounded-full border-2 border-ink px-4 text-[13px] font-extrabold">
              Avisa-me
            </Link>
          ) : (
            product.price !== null && <QuickAdd sapProduct={product.sapProduct} name={product.name} />
          )}
        </div>
      </div>
    </article>
  );
}

