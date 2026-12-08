import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { getCartView } from "@/lib/cart";
import { getStoreCatalog, stockLabel } from "@/lib/catalog";
import { formatEur } from "@/lib/format";
import { PAGE, familyStyle } from "@/lib/design";
import { CatalogError } from "@/components/loja/CatalogError";
import { QuickAdd } from "@/components/loja/QuickAdd";
import Bottle from "@/components/Bottle";
import { ButtonLink } from "@/components/ui/Button";
import { Accent } from "@/components/ui/Title";
import { ArrowIcon, SparkleIcon } from "@/components/ui/icons";
import { removeFromCart, updateQuantity } from "./actions";
import { VAT_RATE, vatIncluded } from "@/lib/vat";

export const metadata: Metadata = { title: "Carrinho" };


export default function CarrinhoPage() {
  return (
    <div className={`${PAGE} flex flex-col gap-7 pt-6`}>
      <Suspense
        fallback={
          <>
            <h1 className="title text-[clamp(48px,6vw,80px)] tracking-[-0.05em]">O teu <Accent>carrinho</Accent></h1>
            <p className="text-muted">A carregar carrinho…</p>
          </>
        }
      >
        <Cart />
      </Suspense>
    </div>
  );
}

const qtyButton = "h-12 w-11.5 cursor-pointer text-xl disabled:cursor-default disabled:opacity-40";

// Sugestões "Completa o teu pedido": perfumes em stock que ainda não estão no carrinho
async function Upsell({ inCart }: { inCart: string[] }) {
  await connection();
  const catalog = await getStoreCatalog().catch(() => []);
  const picks = catalog.filter((p) => p.stockStatus !== "out" && p.price !== null && !inCart.includes(p.sapProduct)).slice(0, 3);
  if (picks.length === 0) return null;
  return (
    <section aria-labelledby="upsell-title" className="flex flex-col gap-3.5 pt-5">
      <h2 id="upsell-title" className="font-display text-[28px] font-extrabold tracking-[-0.02em]">Completa o teu pedido</h2>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(240px,100%),1fr))] gap-3">
        {picks.map((p) => (
          <div key={p.sapProduct} className={`flex items-center gap-3 rounded-3xl px-3.5 py-3 ${familyStyle(p.info?.family).tintClass}`}>
            <Bottle code={p.sapProduct} width={56} className="shrink-0" />
            <Link href={`/produto/${encodeURIComponent(p.sapProduct)}`} className="flex min-w-0 flex-auto flex-col gap-0.5">
              <span className="text-base font-extrabold">{p.name}</span>
              <span className="text-[13px] text-muted-2">{formatEur(p.price!)}{p.info && ` · ${p.info.sizeMl} ml`}</span>
            </Link>
            <QuickAdd sapProduct={p.sapProduct} name={p.name} variant="ink" />
          </div>
        ))}
      </div>
    </section>
  );
}

async function Cart() {
  let cart;
  try {
    cart = await getCartView();
  } catch {
    return <CatalogError />;
  }
  const count = cart.lines.reduce((s, l) => s + l.quantity, 0);
  const countLabel = count === 1 ? "1 artigo" : `${count} artigos`;

  return (
    <>
      <div className="flex flex-wrap items-center gap-4">
        <h1 className="title text-[clamp(48px,6vw,80px)] tracking-[-0.05em]">O teu <Accent>carrinho</Accent></h1>
        <span aria-live="polite" className="rounded-full bg-nevoa px-3.5 py-2 text-sm font-extrabold">{countLabel}</span>
      </div>

      <div className="flex flex-wrap items-start gap-8">
        <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-3.5">
          {cart.lines.length === 0 ? (
            <div className="flex flex-col items-center gap-4 rounded-[32px] bg-nevoa px-6 py-14 text-center">
              <span className="font-display text-[34px] font-extrabold tracking-[-0.03em]">O teu carrinho está vazio.</span>
              <span className="text-base text-muted">Descobre o perfume certo em 30 segundos.</span>
              <div className="flex flex-wrap justify-center gap-2.5">
                <ButtonLink href="/catalogo" variant="ink">Ver perfumes</ButtonLink>
                <ButtonLink href="/assistente" variant="lima"><SparkleIcon />Fazer o quiz</ButtonLink>
              </div>
            </div>
          ) : (
            cart.lines.map((line) => {
              const p = line.product;
              const max = p ? Math.min(p.stock, 99) : 0;
              const name = p?.name ?? line.sapProduct;
              const href = `/produto/${encodeURIComponent(line.sapProduct)}`;
              return (
                <article key={line.sapProduct} className="flex flex-wrap items-center gap-5 rounded-card border-2 border-linha-2 p-3.5">
                  <Link
                    href={href}
                    tabIndex={-1}
                    aria-hidden
                    className={`flex h-36 w-30 shrink-0 items-end justify-center rounded-[20px] ${familyStyle(p?.info?.family).tintClass}`}
                  >
                    <Bottle code={line.sapProduct} width={90} className="mb-1.5" />
                  </Link>
                  <div className="flex min-w-0 flex-[1_1_200px] flex-col gap-1.5">
                    {p?.info && <span className="text-xs font-bold tracking-[0.08em] text-muted uppercase">{p.info.family}</span>}
                    <Link href={href} className="font-display text-[26px] font-extrabold tracking-[-0.02em] hover:text-violeta">{name}</Link>
                    {p && (
                      <span className="text-sm text-muted">
                        {p.info && `${p.info.sizeMl} ml · `}{p.price !== null && `${formatEur(p.price)} cada`}
                        {p.listPrice !== null && <> · <span className="line-through">{formatEur(p.listPrice)}</span> <span className="font-bold text-violeta">−{p.discount?.pct}%</span></>}
                      </span>
                    )}
                    {line.problem ? (
                      <span role="alert" className="self-start rounded-full bg-erro-bg px-2.5 py-1 text-xs font-extrabold text-erro">{line.problem}</span>
                    ) : (
                      p && (
                        <span className={`inline-flex items-center gap-1.5 self-start rounded-full px-2.5 py-1 text-xs font-extrabold ${p.stockStatus === "low" ? "bg-lima" : "bg-entregue-bg"}`}>
                          <span aria-hidden className={`size-2 rounded-full ${p.stockStatus === "low" ? "bg-ink" : "bg-em-stock"}`} />
                          {stockLabel[p.stockStatus]}
                        </span>
                      )
                    )}
                  </div>

                  <div className="flex items-center gap-4">
                    {/* Cada botão é um pequeno formulário que chama a Server Action com a nova quantidade */}
                    <div className="flex h-12 items-center rounded-full bg-nevoa">
                      <form action={updateQuantity}>
                        <input type="hidden" name="sapProduct" value={line.sapProduct} />
                        <input type="hidden" name="quantity" value={line.quantity - 1} />
                        <button type="submit" aria-label={`Diminuir quantidade de ${name}`} className={qtyButton}>−</button>
                      </form>
                      <span className="min-w-6 text-center text-base font-extrabold">{line.quantity}</span>
                      <form action={updateQuantity}>
                        <input type="hidden" name="sapProduct" value={line.sapProduct} />
                        <input type="hidden" name="quantity" value={line.quantity + 1} />
                        <button type="submit" aria-label={`Aumentar quantidade de ${name}`} disabled={line.quantity >= max} className={qtyButton}>+</button>
                      </form>
                    </div>
                    <span className="min-w-25 text-right font-display text-[22px] font-extrabold">
                      {p?.price != null ? formatEur(line.subtotal) : "—"}
                    </span>
                    <form action={removeFromCart}>
                      <input type="hidden" name="sapProduct" value={line.sapProduct} />
                      <button
                        type="submit"
                        aria-label={`Remover ${name}`}
                        className="btn-lift flex size-11 cursor-pointer items-center justify-center rounded-full bg-nevoa"
                      >
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
                          <path d="M6 6l12 12M18 6L6 18" />
                        </svg>
                      </button>
                    </form>
                  </div>
                </article>
              );
            })
          )}

          <Suspense fallback={null}>
            <Upsell inCart={cart.lines.map((l) => l.sapProduct)} />
          </Suspense>
        </div>

        {cart.lines.length > 0 && (
          <aside aria-labelledby="sum-title" className="flex min-w-0 flex-[1_1_360px] flex-col gap-4 rounded-[32px] bg-nevoa p-7">
            <h2 id="sum-title" className="font-display text-3xl font-extrabold tracking-[-0.02em]">Resumo</h2>
            <div className="flex justify-between gap-3 text-[15px]">
              <span className="text-muted">Subtotal · {countLabel}</span>
              <span className="font-bold">{formatEur(cart.total)}</span>
            </div>
            {/* TODO: portes ainda não definidos; o código promocional do mockup não existe */}
            <div className="flex justify-between gap-3 text-[15px]">
              <span className="text-muted">Portes</span>
              <span className="font-bold">Calculados no checkout</span>
            </div>
            <div className="flex items-baseline justify-between border-t-2 border-linha pt-4">
              <span className="text-[17px] font-extrabold">Total</span>
              <span aria-live="polite" className="font-display text-[42px] font-extrabold tracking-[-0.03em]">{formatEur(cart.total)}</span>
            </div>
            <span className="text-[13px] leading-normal text-muted">
              IVA ({VAT_RATE * 100}%) incluído: {formatEur(vatIncluded(cart.total))}. A fatura é emitida pelo SAP depois do pagamento.
            </span>
            {cart.canCheckout ? (
              <ButtonLink href="/checkout" size="lg" className="h-15 text-[17px]">Finalizar compra<ArrowIcon /></ButtonLink>
            ) : (
              <>
                <span aria-disabled className="flex h-15 items-center justify-center rounded-full bg-violeta text-[17px] font-bold text-white opacity-50">
                  Finalizar compra
                </span>
                <span className="text-[13px] font-semibold text-erro">Corrige os artigos assinalados para continuar.</span>
              </>
            )}
            {/* TODO: métodos de pagamento do mockup; o checkout ainda está em construção */}
            <div className="flex flex-wrap justify-center gap-1.5">
              {["MB WAY", "Multibanco", "Cartão"].map((m) => (
                <span key={m} className="rounded-full bg-white px-3 py-1.5 text-[13px] font-bold">{m}</span>
              ))}
            </div>
          </aside>
        )}
      </div>
    </>
  );
}
