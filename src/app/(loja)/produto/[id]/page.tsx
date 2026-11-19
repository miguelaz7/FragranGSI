import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";
import { getStoreCatalog, stockLabel, type CatalogProduct } from "@/lib/catalog";
import { formatEur } from "@/lib/format";
import { PAGE, bottleFor, familyStyle, isDark, productProfile } from "@/lib/design";
import { ProductCard } from "@/components/loja/ProductCard";
import { ProductGallery } from "@/components/loja/ProductGallery";
import { CatalogError } from "@/components/loja/CatalogError";
import { AddToCart } from "@/components/loja/AddToCart";
import { Accent } from "@/components/ui/Title";
import { ArrowIcon } from "@/components/ui/icons";

export const metadata: Metadata = { title: "Perfume" };

const GENDER_LABEL: Record<string, string> = { mulher: "Mulher", homem: "Homem", unissexo: "Unissexo" };

const PYRAMID = [
  { key: "topNotes", title: "Topo", when: "Os primeiros 15 minutos", width: "w-[56%]", mix: 35 },
  { key: "heartNotes", title: "Coração", when: "Durante horas", width: "w-[78%]", mix: 65 },
  { key: "baseNotes", title: "Fundo", when: "Até ao fim do dia", width: "w-full", mix: 100 },
] as const;

// TODO: prazos de envio e devoluções ainda não estão definidos (devoluções no SAP não estão ativas)
const INFO_BOXES = [
  { title: "Envio", text: "[PRAZO DE ENVIO]" },
  { title: "Pagamento", text: "MB WAY, Multibanco ou cartão" },
  { title: "Devoluções", text: "Pedes na tua conta" },
];

const splitNotes = (s: string) => s.split(",").map((n) => n.trim()).filter(Boolean);

export default function ProdutoPage({ params }: PageProps<"/produto/[id]">) {
  return (
    <Suspense fallback={<p className={`${PAGE} py-10 text-muted`}>A carregar perfume…</p>}>
      <Product params={params} />
    </Suspense>
  );
}

async function Product({ params }: { params: PageProps<"/produto/[id]">["params"] }) {
  await connection();
  // O id é o nº de material SAP (ex.: PERF001-093)
  const id = decodeURIComponent((await params).id);

  // Usa o mesmo catálogo em cache da listagem (nome, preço e stock do Moloni + ficha local)
  let catalog: CatalogProduct[];
  try {
    catalog = await getStoreCatalog();
  } catch {
    return (
      <div className={`${PAGE} py-10`}>
        <CatalogError />
      </div>
    );
  }

  const product = catalog.find((p) => p.sapProduct === id);
  if (!product) notFound();
  const { info } = product;
  const style = familyStyle(info?.family);

  // No SAP cada tamanho é um material diferente: os "tamanhos" são os
  // materiais com o mesmo nome e outro volume
  const sizes = info
    ? catalog
        .filter((p) => p.name === product.name && p.info && p.info.concentration === info.concentration)
        .sort((a, b) => a.info!.sizeMl - b.info!.sizeMl)
    : [];

  // Sugestões: mesma família olfativa (primeira palavra), senão outros em stock
  const familyWord = info?.family.split(" ")[0].toLowerCase();
  const others = catalog.filter((p) => p.name !== product.name && p.stockStatus !== "out");
  const sameFamily = others.filter((p) => familyWord && p.info?.family.toLowerCase().includes(familyWord));
  const related = (sameFamily.length > 0 ? sameFamily : others).slice(0, 4);

  const canBuy = product.price !== null && product.stockStatus !== "out";
  // Primeira nota de cada camada + a segunda do coração, para a galeria
  const floatingNotes = info
    ? [splitNotes(info.topNotes)[0], splitNotes(info.heartNotes)[0], splitNotes(info.baseNotes)[0], splitNotes(info.heartNotes)[1]].filter(Boolean)
    : [];
  const profile = info ? productProfile(info) : null;
  const baseText = isDark(style.strong) ? "text-white" : "text-ink";

  return (
    <>
      <nav aria-label="Caminho" className={`${PAGE} flex flex-wrap gap-2 pt-3 pb-5 text-sm text-muted`}>
        <Link href="/" className="hover:text-violeta">Início</Link><span aria-hidden>/</span>
        <Link href="/catalogo" className="hover:text-violeta">Perfumes</Link><span aria-hidden>/</span>
        <span>{product.name}</span>
      </nav>

      <section className={`${PAGE} flex flex-wrap items-start gap-12`}>
        <ProductGallery
          name={product.name}
          tint={style.tint}
          bottle={bottleFor(product.sapProduct, info?.family)}
          photo={info?.imageUrl}
          notes={floatingNotes}
        />

        <div className="flex min-w-0 flex-[1_1_420px] flex-col gap-6 pt-2">
          {info && (
            <div className="flex flex-wrap gap-2 text-[13px] font-bold">
              <span className="inline-flex h-8.5 items-center gap-2 rounded-full px-3.5" style={{ background: style.tint }}>
                <span aria-hidden className="size-2.5 rounded-full" style={{ background: style.strong }} />
                {info.family}
              </span>
              <span className="inline-flex h-8.5 items-center rounded-full bg-nevoa px-3.5">{GENDER_LABEL[info.gender] ?? info.gender}</span>
              <span className="inline-flex h-8.5 items-center rounded-full bg-nevoa px-3.5">{info.concentration}</span>
              {info.featured && <span className="inline-flex h-8.5 items-center rounded-full bg-ink px-3.5 font-extrabold text-lima">Em destaque</span>}
            </div>
          )}
          <h1 className="title text-[clamp(52px,6vw,84px)] leading-[0.9] tracking-[-0.05em]">{product.name}</h1>
          {info?.description && <p className="text-lg leading-relaxed text-muted-2">{info.description}</p>}

          <div className="flex flex-wrap items-baseline gap-3">
            {product.price !== null ? (
              <>
                <span className="font-display text-[44px] font-extrabold tracking-[-0.03em]">{formatEur(product.price)}</span>
                <span className="text-sm text-muted">
                  IVA incluído{info && info.sizeMl > 0 && ` · ${formatEur(product.price / info.sizeMl)} / ml`}
                </span>
              </>
            ) : (
              <span className="text-muted">Preço indisponível de momento</span>
            )}
          </div>

          {sizes.length > 0 && (
            <div role="group" aria-labelledby="tamanho" className="flex flex-col gap-2.5">
              <span id="tamanho" className="text-[13px] font-extrabold tracking-widest uppercase">Tamanho</span>
              <div className="grid grid-cols-3 gap-2.5">
                {sizes.map((s) => {
                  const current = s.sapProduct === product.sapProduct;
                  const content = (
                    <>
                      <span className="text-lg font-extrabold">{s.info!.sizeMl} ml</span>
                      {s.price !== null && <span className="text-[13px] font-medium">{formatEur(s.price)}</span>}
                    </>
                  );
                  const box = "flex h-19 flex-col items-center justify-center gap-0.5 rounded-[20px] border-2";
                  return current ? (
                    <span key={s.sapProduct} aria-current="true" className={`${box} border-ink bg-ink text-white`}>{content}</span>
                  ) : (
                    <Link key={s.sapProduct} href={`/produto/${encodeURIComponent(s.sapProduct)}`} className={`btn-lift ${box} border-linha bg-white`}>
                      {content}
                    </Link>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5 text-[15px] font-bold">
            <span
              aria-hidden
              className={`size-2.5 rounded-full ${product.stockStatus === "out" ? "bg-muted-escuro" : product.stockStatus === "low" ? "bg-ink ring-4 ring-lima" : "bg-em-stock ring-4 ring-entregue-bg"}`}
            />
            {stockLabel[product.stockStatus]}
            {product.stockStatus !== "out" && ` · ${product.stock} ${product.stock === 1 ? "unidade" : "unidades"}`}
            <span className="font-normal text-muted">stock atualizado ao minuto</span>
          </div>

          {canBuy ? (
            <AddToCart sapProduct={product.sapProduct} maxQuantity={product.stock} price={product.price!} />
          ) : (
            <button type="button" disabled className="h-15 rounded-full bg-violeta px-8 text-[17px] font-bold text-white opacity-50 sm:self-start">
              Indisponível
            </button>
          )}

          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(150px,100%),1fr))] gap-2.5">
            {INFO_BOXES.map((b) => (
              <div key={b.title} className="flex flex-col gap-1 rounded-[20px] bg-nevoa p-4">
                <span className="text-xs font-extrabold tracking-widest text-muted uppercase">{b.title}</span>
                <span className="text-[15px] font-bold">{b.text}</span>
              </div>
            ))}
            <div className="flex flex-col gap-1 rounded-[20px] bg-nevoa p-4">
              <span className="text-xs font-extrabold tracking-widest text-muted uppercase">Referência</span>
              <span className="text-[15px] font-bold">{product.sapProduct}</span>
            </div>
          </div>
        </div>
      </section>

      {info && profile && (
        <section aria-labelledby="cheiro" className={`${PAGE} flex flex-col gap-8 pt-24`}>
          <h2 id="cheiro" className="title text-[clamp(40px,5vw,64px)] leading-[0.95]">Como é que <Accent>cheira?</Accent></h2>
          <div className="flex flex-wrap items-stretch gap-5">
            <div className="flex min-w-0 flex-[3_1_520px] flex-col gap-6 rounded-[32px] border-2 border-linha-2 p-8">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-display text-[26px] font-extrabold tracking-[-0.02em]">Pirâmide olfativa</span>
                <span className="text-sm text-muted">Como evolui na pele</span>
              </div>
              <div className="flex flex-col items-center gap-2.5">
                {PYRAMID.map((tier) => (
                  <div
                    key={tier.key}
                    className={`${tier.width} flex min-w-[min(280px,100%)] flex-col items-center gap-1 rounded-3xl px-5.5 py-4.5 text-center ${tier.mix === 100 ? baseText : "text-ink"}`}
                    style={{ background: `color-mix(in srgb, ${style.strong} ${tier.mix}%, white)` }}
                  >
                    <span className="text-xs font-extrabold tracking-[0.12em] uppercase">{tier.title}</span>
                    <span className="font-display text-[22px] font-extrabold tracking-[-0.01em]">{info[tier.key]}</span>
                    <span className="text-sm font-medium">{tier.when}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="flex min-w-0 flex-[2_1_340px] flex-col gap-5.5 rounded-[32px] bg-nevoa p-8">
              <span className="font-display text-[26px] font-extrabold tracking-[-0.02em]">Perfil</span>
              {profile.meters.map((m) => (
                <div key={m.label} className="flex flex-col gap-2">
                  <div className="flex justify-between text-[15px] font-bold">
                    <span>{m.label}</span>
                    <span className="text-muted">{m.value}/5</span>
                  </div>
                  <div aria-hidden className="grid grid-cols-5 gap-1.5">
                    {[1, 2, 3, 4, 5].map((i) => (
                      <span key={i} className={`h-2.5 rounded-full ${i <= m.value ? "bg-violeta" : "bg-[#DDD6EA]"}`} />
                    ))}
                  </div>
                </div>
              ))}
              <div className="flex flex-col gap-2.5 pt-1.5">
                <span className="text-[13px] font-extrabold tracking-widest uppercase">Ideal para</span>
                <div className="flex flex-wrap gap-2">
                  {profile.ideal.map((t) => <span key={t} className="rounded-full bg-white px-3.5 py-2 text-sm font-bold">{t}</span>)}
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {related.length > 0 && (
        <section className={`${PAGE} flex flex-col gap-8 pt-24`}>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 className="title text-[clamp(40px,5vw,64px)] leading-[0.95]">Também vais <Accent>gostar</Accent></h2>
            <Link href="/catalogo" className="inline-flex min-h-11 items-center gap-2 text-[15px] font-bold hover:text-violeta">
              Ver o catálogo<ArrowIcon size={18} />
            </Link>
          </div>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(260px,100%),1fr))] gap-6">
            {related.map((p) => <ProductCard key={p.sapProduct} product={p} />)}
          </div>
        </section>
      )}
    </>
  );
}
