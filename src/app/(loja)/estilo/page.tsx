import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getStoreCatalog } from "@/lib/catalog";
import { FAMILY_STYLES, type BottleShape } from "@/lib/design";
import { Bottle } from "@/components/ui/Bottle";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Pill, StockBadge } from "@/components/ui/Pill";
import { Accent } from "@/components/ui/Title";
import { ArrowIcon } from "@/components/ui/icons";
import { ProductCard } from "@/components/loja/ProductCard";

// Montra dos componentes base (só em desenvolvimento: em produção dá 404).
// Serve para rever o visual sem ter de passar por todos os ecrãs.
export const metadata = { title: "Componentes" };

const shapes: BottleShape[] = ["square", "slim", "round", "tall", "wide"];

async function RealProducts() {
  await connection();
  const catalog = await getStoreCatalog().catch(() => []);
  if (catalog.length === 0) return <p className="text-muted">Sem perfumes no catálogo da loja (ou o Moloni não respondeu).</p>;
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(260px,100%),1fr))] gap-6">
      {catalog.slice(0, 4).map((p) => <ProductCard key={p.sapProduct} product={p} />)}
    </div>
  );
}

export default function EstiloPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <div className="flex flex-col gap-16 py-10">
      <h1 className="title text-[clamp(48px,7vw,96px)]">Componentes <Accent>base</Accent></h1>

      <section className="flex flex-col gap-4">
        <h2 className="title text-4xl">Botões</h2>
        <div className="flex flex-wrap items-center gap-3">
          <Button>Adicionar ao carrinho</Button>
          <ButtonLink href="/catalogo" variant="lima" size="lg">Ver todos os perfumes<ArrowIcon /></ButtonLink>
          <Button variant="ink">Limpar filtros</Button>
          <Button variant="outline">Avisa-me</Button>
          <Button variant="soft" size="sm">Secundário</Button>
          <Button disabled>Desativado</Button>
        </div>
        <div className="flex flex-wrap items-center gap-3 rounded-section bg-ink p-6 text-white">
          <ButtonLink href="/assistente" variant="lima" size="lg">Começar o quiz<ArrowIcon /></ButtonLink>
          <Button variant="outline">Contorno sobre escuro</Button>
        </div>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="title text-4xl">Pills e badges</h2>
        <div className="flex flex-wrap gap-2">
          <Pill sparkle>Assistente com IA</Pill>
          <Pill tone="ink">N.º 1</Pill>
          <Pill tone="violeta">94% match</Pill>
          <Pill tone="nevoa">Eau de Parfum</Pill>
          <StockBadge status="ok" className="ring-1 ring-linha" />
          <StockBadge status="low" />
          <StockBadge status="out" />
        </div>
        <div className="flex flex-wrap gap-2">
          <Pill tone="pendente">Pendente</Pill>
          <Pill tone="enviada">Enviada</Pill>
          <Pill tone="entregue">Entregue</Pill>
          <Pill tone="erro">Erro</Pill>
        </div>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="title text-4xl">Frascos <Accent>por família</Accent></h2>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-4">
          {Object.values(FAMILY_STYLES).map((f, i) => (
            <div key={f.label} className={`flex flex-col items-center gap-3 rounded-card p-5 ${f.tintClass}`}>
              <Bottle liquid={f.strong} shape={shapes[i % shapes.length]} width={110} />
              <span className="font-display text-xl font-extrabold">{f.label}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="title text-4xl">ProductCard <Accent>com dados reais</Accent></h2>
        <Suspense fallback={<p className="text-muted">A carregar perfumes…</p>}>
          <RealProducts />
        </Suspense>
      </section>
    </div>
  );
}
