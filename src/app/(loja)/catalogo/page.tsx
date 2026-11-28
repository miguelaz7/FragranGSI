import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { getStoreCatalog, type CatalogProduct } from "@/lib/catalog";
import { CONCENTRATIONS, GENDERS } from "@/lib/product-options";
import { FAMILY_STYLES, PAGE, familyKey, type FamilyKey } from "@/lib/design";
import { ProductCard } from "@/components/loja/ProductCard";
import { CatalogError } from "@/components/loja/CatalogError";
import { FilterForm } from "@/components/loja/FilterForm";
import { Bottle } from "@/components/ui/Bottle";
import { ButtonLink } from "@/components/ui/Button";
import { Pill } from "@/components/ui/Pill";
import { Accent } from "@/components/ui/Title";
import { ArrowIcon } from "@/components/ui/icons";

export const metadata: Metadata = { title: "Perfumes" };

// Os filtros vivem no URL (?genero=mulher&familia=Floral…): um formulário GET
// (FilterForm). Os links do cabeçalho e da página inicial usam os mesmos parâmetros.
type Filters = {
  q: string;
  genero: string[];
  familia: string[];
  concentracao: string[];
  stock: boolean;
  ordenar: string;
};

const SORTS = [
  // TODO: o mockup tem "Mais populares"; ainda não há dados de popularidade
  { value: "nome", label: "Nome: A–Z" },
  { value: "preco-asc", label: "Preço: mais baixo" },
  { value: "preco-desc", label: "Preço: mais alto" },
];

// Os selects "Todos…" enviam um valor vazio: não conta como filtro
function asList(v: string | string[] | undefined) {
  return (v === undefined ? [] : Array.isArray(v) ? v : [v]).filter((x) => x !== "");
}

function parseFilters(sp: Record<string, string | string[] | undefined>): Filters {
  return {
    q: (asList(sp.q)[0] ?? "").trim(),
    genero: asList(sp.genero),
    familia: asList(sp.familia),
    concentracao: asList(sp.concentracao),
    stock: sp.stock === "1",
    ordenar: asList(sp.ordenar)[0] ?? "nome",
  };
}

const norm = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

function applyFilters(products: CatalogProduct[], f: Filters) {
  const result = products.filter((p) => {
    const info = p.info;
    if (f.stock && p.stockStatus === "out") return false;
    if (f.genero.length && !(info && f.genero.includes(info.gender))) return false;
    // "Amadeirado" apanha também "Oriental amadeirado"
    if (f.familia.length && !(info && f.familia.some((fam) => norm(info.family).includes(norm(fam))))) return false;
    if (f.concentracao.length && !(info && f.concentracao.includes(info.concentration))) return false;
    if (f.q) {
      const text = norm([p.name, info?.family, info?.topNotes, info?.heartNotes, info?.baseNotes].join(" "));
      if (!text.includes(norm(f.q))) return false;
    }
    return true;
  });
  // Produtos sem preço vão sempre para o fim
  const price = (p: CatalogProduct, dir: 1 | -1) => p.price ?? dir * Infinity;
  if (f.ordenar === "preco-asc") result.sort((a, b) => price(a, 1) - price(b, 1));
  if (f.ordenar === "preco-desc") result.sort((a, b) => price(b, -1) - price(a, -1));
  return result;
}

// Chips de família (como no mockup): cada um é um link que troca só o filtro de família
const CHIPS: FamilyKey[] = ["amadeirado", "floral", "oriental", "citrico", "aquatico", "verde", "gourmand"];

/** URL do catálogo com os filtros atuais, mas com outra família (ou nenhuma). */
function hrefWithFamily(f: Filters, familia: string | null) {
  const sp = new URLSearchParams();
  if (f.q) sp.set("q", f.q);
  f.genero.forEach((g) => sp.append("genero", g));
  if (familia) sp.set("familia", familia);
  f.concentracao.forEach((c) => sp.append("concentracao", c));
  if (f.stock) sp.set("stock", "1");
  if (f.ordenar !== "nome") sp.set("ordenar", f.ordenar);
  const qs = sp.toString();
  return qs ? `/catalogo?${qs}` : "/catalogo";
}

const pillSelect = "h-11 cursor-pointer rounded-full border-0 bg-white px-3.5 text-sm font-semibold text-ink";

export default function CatalogoPage({ searchParams }: PageProps<"/catalogo">) {
  return (
    <Suspense
      fallback={
        <div className={PAGE}>
          <p className="py-10 text-muted">A carregar perfumes…</p>
        </div>
      }
    >
      <Catalog searchParams={searchParams} />
    </Suspense>
  );
}

async function Catalog({ searchParams }: { searchParams: PageProps<"/catalogo">["searchParams"] }) {
  await connection();
  const filters = parseFilters(await searchParams);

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
  const products = applyFilters(catalog, filters);
  // Chip ativo: só quando há exatamente uma família no URL
  const activeFamily = filters.familia.length === 1 ? familyKey(filters.familia[0]) : null;
  const allChip = filters.familia.length === 0;
  const pct = catalog.length ? Math.round((products.length / catalog.length) * 100) : 0;

  return (
    <>
      <section className="px-[clamp(16px,3vw,40px)] pt-2">
        {/* key: quando os filtros do URL mudam (ex.: clique em "Unissexo" no cabeçalho),
            o formulário é recriado e os campos mostram o filtro aplicado */}
        <FilterForm key={JSON.stringify(filters)} className="flex flex-col gap-7 rounded-section bg-nevoa p-[clamp(24px,4vw,48px)]">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div className="flex max-w-[760px] flex-col gap-3.5">
              <nav aria-label="Caminho" className="flex gap-2 text-sm text-muted">
                <Link href="/" className="hover:text-violeta">Início</Link><span aria-hidden>/</span><span>Perfumes</span>
              </nav>
              <h1 className="title text-[clamp(48px,7vw,96px)] leading-[0.9] tracking-[-0.05em]">Todos os <Accent>perfumes</Accent></h1>
              <p className="text-[17px] leading-normal text-muted">
                {catalog.length} {catalog.length === 1 ? "fragrância" : "fragrâncias"}, com stock e preço sempre atualizados.
              </p>
            </div>
            <div aria-hidden className="flex items-end">
              <Bottle liquid="#FF4F9A" shape="round" cap="#E9C46A" width={104} simple className="-rotate-10" />
              <Bottle liquid="#5B2EFF" shape="square" width={140} simple className="-ml-3.5" />
              <Bottle liquid="#FFC300" shape="slim" width={100} simple className="-ml-3.5 rotate-9" />
            </div>
          </div>

          <div role="group" aria-label="Filtrar por família olfativa" className="flex flex-wrap gap-2">
            <Link
              href={hrefWithFamily(filters, null)}
              aria-current={allChip ? "true" : undefined}
              className={`btn-lift inline-flex h-11.5 items-center gap-2.5 rounded-full pr-4.5 pl-3.5 text-[15px] font-bold ${allChip ? "bg-ink text-white" : "bg-white"}`}
            >
              <span aria-hidden className="size-3.5 rounded-full bg-ink ring-2 ring-white" />
              Todos
            </Link>
            {CHIPS.map((key) => {
              const f = FAMILY_STYLES[key];
              const on = activeFamily === key;
              return (
                <Link
                  key={key}
                  href={hrefWithFamily(filters, f.label)}
                  aria-current={on ? "true" : undefined}
                  className={`btn-lift inline-flex h-11.5 items-center gap-2.5 rounded-full pr-4.5 pl-3.5 text-[15px] font-bold ${on ? "bg-ink text-white" : "bg-white"}`}
                >
                  <span aria-hidden className="size-3.5 rounded-full ring-2 ring-white" style={{ background: f.strong }} />
                  {f.label}
                </Link>
              );
            })}
          </div>

          {/* Filtros que não aparecem como campos continuam no formulário */}
          {filters.familia.map((f) => <input key={f} type="hidden" name="familia" value={f} />)}
          {filters.q && <input type="hidden" name="q" value={filters.q} />}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t-2 border-linha pt-5">
            <span aria-live="polite" className="flex flex-wrap items-center gap-3 font-display text-xl font-extrabold">
              {products.length} {products.length === 1 ? "perfume" : "perfumes"}
              {filters.q && (
                <Link href={hrefWithFamily({ ...filters, q: "" }, filters.familia[0] ?? null)} className="font-sans">
                  <Pill tone="white">Pesquisa: “{filters.q}” <span aria-hidden>✕</span><span className="sr-only">(limpar pesquisa)</span></Pill>
                </Link>
              )}
            </span>
            <div className="flex flex-wrap items-center gap-2.5 text-sm font-bold">
              {/* Interruptor "Só em stock": é uma caixa de verificação, aplica-se ao mudar */}
              <label className="inline-flex h-11 cursor-pointer items-center gap-2.5 rounded-full bg-white pr-4 pl-1.5">
                <input type="checkbox" role="switch" name="stock" value="1" defaultChecked={filters.stock} className="peer sr-only" />
                <span
                  aria-hidden
                  className="relative h-6.5 w-11 rounded-full bg-[#A79FB6] transition-colors peer-checked:bg-violeta peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-violeta after:absolute after:top-[3px] after:left-[3px] after:size-5 after:rounded-full after:bg-white after:transition-[left] peer-checked:after:left-[21px]"
                />
                Só em stock
              </label>
              <label className="inline-flex items-center gap-2.5">
                <span className="sr-only">Género</span>
                <select name="genero" defaultValue={filters.genero[0] ?? ""} className={pillSelect}>
                  <option value="">Todos os géneros</option>
                  {GENDERS.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}
                </select>
              </label>
              <label className="inline-flex items-center gap-2.5">
                <span className="sr-only">Concentração</span>
                <select name="concentracao" defaultValue={filters.concentracao[0] ?? ""} className={pillSelect}>
                  <option value="">Todas as concentrações</option>
                  {CONCENTRATIONS.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
              <label className="inline-flex items-center gap-2.5">
                Ordenar
                <select name="ordenar" defaultValue={filters.ordenar} className={pillSelect}>
                  {SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                </select>
              </label>
              {/* Só é preciso sem JavaScript: com JS os filtros aplicam-se ao mudar */}
              <noscript>
                <button type="submit" className="h-11 rounded-full bg-ink px-5 font-bold text-white">Aplicar</button>
              </noscript>
            </div>
          </div>
        </FilterForm>
      </section>

      <section className={`${PAGE} pt-10`}>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(260px,100%),1fr))] gap-6">
          {products.map((p) => <ProductCard key={p.sapProduct} product={p} />)}

          {products.length > 0 ? (
            <Link
              href="/assistente"
              className="lift relative flex min-h-[440px] flex-col justify-between gap-5 overflow-hidden rounded-card bg-violeta p-7 text-white"
            >
              <span aria-hidden className="absolute -right-15 -bottom-15 size-55 rounded-full bg-lima" />
              <Pill sparkle size="xs">Assistente com IA</Pill>
              <span className="relative flex flex-col gap-3">
                <span className="font-display text-4xl leading-none font-extrabold tracking-[-0.03em]">Indeciso? Faz o quiz.</span>
                <span className="text-[15px] leading-normal text-violeta-claro">Três perguntas e recebes sugestões, só entre os perfumes em stock.</span>
              </span>
              <span className="relative inline-flex h-12 items-center gap-2 self-start rounded-full bg-white px-5 text-[15px] font-bold text-ink">
                Começar<ArrowIcon size={18} />
              </span>
            </Link>
          ) : (
            <div className="col-span-full flex flex-col items-center gap-3.5 rounded-[32px] bg-nevoa px-6 py-12 text-center">
              <span className="font-display text-3xl font-extrabold tracking-[-0.02em]">
                {catalog.length === 0 ? "Ainda não há perfumes no catálogo." : "Nenhum perfume com estes filtros."}
              </span>
              {catalog.length > 0 && (
                <>
                  <span className="text-[15px] text-muted">Experimenta outra família ou mostra também os esgotados.</span>
                  <ButtonLink href="/catalogo" variant="ink">Limpar filtros</ButtonLink>
                </>
              )}
            </div>
          )}
        </div>

        {catalog.length > 0 && (
          <div className="flex flex-col items-center gap-3.5 pt-14">
            <span className="text-sm text-muted">A mostrar {products.length} de {catalog.length}</span>
            <div aria-hidden className="h-1.5 w-60 overflow-hidden rounded-full bg-linha">
              <div className="h-full rounded-full bg-violeta" style={{ width: `${pct}%` }} />
            </div>
          </div>
        )}
      </section>
    </>
  );
}
