import { formatEur } from "@/lib/format";
import type { CatalogProduct } from "@/lib/catalog";

// Preço de um perfume na loja. Com desconto (K004 no SAP): o preço final, o anterior
// riscado e, no tamanho grande, até quando dura a promoção.

type Props = { product: Pick<CatalogProduct, "price" | "listPrice" | "discount">; size?: "sm" | "lg" };

const fmtDay = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("pt-PT", { day: "numeric", month: "long", timeZone: "UTC" });

export function Price({ product, size = "sm" }: Props) {
  const { price, listPrice, discount } = product;
  if (price === null) return <span className="text-sm font-normal text-muted">Preço indisponível</span>;
  const lg = size === "lg";
  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
      <span className={lg ? "font-display text-[44px] font-extrabold tracking-[-0.03em]" : "text-[19px] font-extrabold"}>
        {formatEur(price)}
      </span>
      {listPrice !== null && (
        <span className={`text-muted line-through ${lg ? "text-xl" : "text-sm"}`}>
          <span className="sr-only">Antes: </span>
          {formatEur(listPrice)}
        </span>
      )}
      {lg && discount?.until && <span className="text-sm font-semibold text-violeta">Promoção até {fmtDay(discount.until)}</span>}
    </span>
  );
}

/** Selo "−10%" para pôr sobre a imagem do perfume. */
export function DiscountSticker({ discount }: { discount: CatalogProduct["discount"] }) {
  if (!discount || discount.pct <= 0) return null;
  return (
    <span className="inline-flex h-9 items-center rounded-full bg-lima px-3 text-sm font-extrabold text-ink shadow-sm">
      −{discount.pct}%
    </span>
  );
}
