import type { Metadata } from "next";
import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth";
import { getCartCount, getCartView } from "@/lib/cart";
import { formatEur } from "@/lib/format";
import { PAGE, bottleFor, familyStyle } from "@/lib/design";
import { CatalogError } from "@/components/loja/CatalogError";
import { PaymentPicker } from "@/components/loja/PaymentPicker";
import { Bottle } from "@/components/ui/Bottle";
import { ButtonLink } from "@/components/ui/Button";
import { Accent } from "@/components/ui/Title";
import { ArrowIcon } from "@/components/ui/icons";

export const metadata: Metadata = { title: "Finalizar compra" };

const VAT = 0.23; // IVA Normal configurado no Moloni (os preços já o incluem)

const input = "h-13 rounded-2xl border-2 border-linha bg-white px-4 text-base font-normal";
const label = "flex flex-col gap-2 text-sm font-bold";
const box = "flex flex-col gap-5 rounded-[32px] border-2 border-linha-2 p-7";

function Step({ n, id, children, current = false }: { n: number; id: string; children: React.ReactNode; current?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <span aria-hidden className={`flex size-9 items-center justify-center rounded-full font-extrabold text-white ${current ? "bg-violeta" : "bg-ink"}`}>{n}</span>
      <h2 id={id} className="font-display text-[26px] font-extrabold tracking-[-0.02em]">{children}</h2>
    </div>
  );
}

export default function CheckoutPage() {
  return (
    <div className={`${PAGE} pt-8`}>
      <Suspense fallback={<p className="text-muted">A carregar…</p>}>
        <Checkout />
      </Suspense>
    </div>
  );
}

async function Checkout() {
  const [user, count] = await Promise.all([getCurrentUser(), getCartCount()]);

  if (count === 0) {
    return (
      <div className="flex flex-col items-center gap-4 rounded-[32px] bg-nevoa px-6 py-14 text-center">
        <h1 className="font-display text-[34px] font-extrabold tracking-[-0.03em]">O teu carrinho está vazio.</h1>
        <ButtonLink href="/catalogo" variant="ink">Ver perfumes</ButtonLink>
      </div>
    );
  }

  // A partir daqui é obrigatório ter sessão: o cliente tem de existir no SAP
  // (Business Partner) e no Moloni para a fatura ser emitida em nome dele.
  if (!user) {
    return (
      <div className="flex max-w-[600px] flex-col items-start gap-5 rounded-section bg-nevoa p-[clamp(28px,4vw,48px)]">
        <h1 className="title text-[clamp(40px,5vw,60px)]">Entra para <Accent>continuar</Accent></h1>
        <p className="text-[17px] leading-relaxed text-muted">
          O teu carrinho ({count} {count === 1 ? "artigo" : "artigos"}) continua aqui depois de entrares.
        </p>
        <ButtonLink href="/conta?voltar=checkout" size="lg">Entrar ou criar conta<ArrowIcon /></ButtonLink>
        <ButtonLink href="/carrinho" variant="outline" size="sm">← Voltar ao carrinho</ButtonLink>
      </div>
    );
  }

  let cart;
  try {
    cart = await getCartView();
  } catch {
    return <CatalogError />;
  }
  const [firstName, ...rest] = user.name.split(/\s+/);

  // TODO: com sessão — gravar os dados, validar stock no Moloni, emitir a fatura-recibo
  // e redirecionar para /confirmacao/[id]. Até lá, o formulário mostra os dados da conta
  // e o botão de pagar fica desativado.
  return (
    <div className="flex flex-wrap items-start gap-8">
      <form className="flex min-w-0 flex-[999_1_560px] flex-col gap-5">
        <h1 className="title mb-1 text-[clamp(44px,5vw,68px)] tracking-[-0.05em]">Quase <Accent>lá.</Accent></h1>

        <section aria-labelledby="s1" className={box}>
          <Step n={1} id="s1">Os teus dados</Step>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(240px,100%),1fr))] gap-3.5">
            <label className={label}>Nome<input name="firstName" autoComplete="given-name" defaultValue={firstName} className={input} /></label>
            <label className={label}>Apelido<input name="lastName" autoComplete="family-name" defaultValue={rest.join(" ")} className={input} /></label>
            <label className={label}>Email<input type="email" name="email" autoComplete="email" defaultValue={user.email} className={input} /></label>
            <label className={label}>
              <span>NIF <span className="font-medium text-muted">(opcional, para a fatura)</span></span>
              <input name="nif" inputMode="numeric" defaultValue={user.nif ?? ""} className={input} />
            </label>
          </div>
        </section>

        <section aria-labelledby="s2" className={box}>
          <Step n={2} id="s2">Entrega</Step>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(240px,100%),1fr))] gap-3.5">
            <label className={`${label} col-span-full`}>Morada<input name="address" autoComplete="street-address" defaultValue={user.address ?? ""} className={input} /></label>
            <label className={label}>Código postal<input name="postalCode" autoComplete="postal-code" defaultValue={user.postalCode ?? ""} className={input} /></label>
            <label className={label}>Localidade<input name="city" autoComplete="address-level2" defaultValue={user.city ?? ""} className={input} /></label>
          </div>
          {/* TODO: prazo e portes ainda não definidos */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] bg-nevoa px-4.5 py-4">
            <span className="flex flex-col gap-0.5">
              <span className="text-[15px] font-extrabold">Envio standard</span>
              <span className="text-[13px] text-muted">[PRAZO DE ENVIO]</span>
            </span>
            <span className="text-[15px] font-extrabold">[PORTES]</span>
          </div>
        </section>

        <section aria-labelledby="s3" className={box}>
          <Step n={3} id="s3" current>Pagamento</Step>
          <PaymentPicker />
        </section>
      </form>

      <aside aria-labelledby="order-title" className="flex min-w-0 flex-[1_1_380px] flex-col gap-4.5 rounded-section bg-ink p-8 text-white">
        <h2 id="order-title" className="font-display text-3xl font-extrabold tracking-[-0.02em]">A tua encomenda</h2>
        {cart.lines.map((line) => {
          const p = line.product;
          return (
            <div key={line.sapProduct} className="flex items-center gap-3.5">
              <span className={`flex h-19 w-16 shrink-0 items-end justify-center rounded-2xl ${familyStyle(p?.info?.family).tintClass}`}>
                <Bottle {...bottleFor(line.sapProduct, p?.info?.family)} width={44} simple className="mb-1" />
              </span>
              <span className="flex flex-auto flex-col gap-0.5">
                <span className="text-base font-extrabold">{p?.name ?? line.sapProduct}</span>
                <span className="text-[13px] text-muted-escuro">{p?.info && `${p.info.sizeMl} ml `}× {line.quantity}</span>
                {line.problem && <span className="text-[13px] font-bold text-floral">{line.problem}</span>}
              </span>
              <span className="text-base font-extrabold">{formatEur(line.subtotal)}</span>
            </div>
          );
        })}
        <div className="flex flex-col gap-2.5 border-t border-ink-line pt-4 text-[15px]">
          <div className="flex justify-between"><span className="text-muted-claro">Subtotal</span><span>{formatEur(cart.total)}</span></div>
          <div className="flex justify-between"><span className="text-muted-claro">Portes</span><span>[PORTES]</span></div>
          <div className="flex justify-between"><span className="text-muted-claro">IVA (23%) incluído</span><span>{formatEur((cart.total * VAT) / (1 + VAT))}</span></div>
        </div>
        <div className="flex items-baseline justify-between border-t border-ink-line pt-4">
          <span className="text-[17px] font-extrabold">Total</span>
          <span className="font-display text-[44px] font-extrabold tracking-[-0.03em]">{formatEur(cart.total)}</span>
        </div>
        <label className="flex items-start gap-2.5 text-sm leading-normal text-muted-claro">
          <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-lima" />
          Li e aceito os termos e condições e a política de devoluções.
        </label>
        <button type="button" disabled className="flex h-15.5 items-center justify-center gap-2.5 rounded-full bg-lima text-lg font-extrabold text-ink disabled:opacity-60">
          Pagar {formatEur(cart.total)}
        </button>
        <span className="text-[13px] leading-normal text-muted-escuro">
          {cart.canCheckout
            ? "O pagamento ainda está em construção. Quando estiver pronto, a fatura-recibo é emitida e enviada para o teu email."
            : "Há artigos que não se podem comprar: volta ao carrinho para os corrigir."}
        </span>
      </aside>
    </div>
  );
}
