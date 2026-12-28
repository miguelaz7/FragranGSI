import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { getStoreCatalog, type CatalogProduct } from "@/lib/catalog";
import { formatEur } from "@/lib/format";
import {
  FAMILY_STYLES,
  MOODS,
  PAGE,
  familyStyle,
  pickByFamilies,
  shortNotes,
  type FamilyKey,
} from "@/lib/design";
import { ProductCard } from "@/components/loja/ProductCard";
import { CatalogError } from "@/components/loja/CatalogError";
import { MoodHero, type HeroPick } from "@/components/loja/MoodHero";
import { EntryCurtain } from "@/components/loja/EntryCurtain";
import Bottle from "@/components/Bottle";
import { pickBottleInfo } from "@/lib/bottle";
import { ButtonLink } from "@/components/ui/Button";
import { Pill } from "@/components/ui/Pill";
import { Accent } from "@/components/ui/Title";
import { ArrowIcon } from "@/components/ui/icons";

// Faixa em movimento da página inicial (o pagamento é simulado: escolhe-se o método no checkout)
const MARQUEE = [
  "Stock em tempo real",
  "Fatura emitida pelo SAP",
  "Assistente com IA",
  "MB WAY, Multibanco ou cartão",
  "Portes grátis",
];

// Momentos → filtro de família do catálogo (o filtro já aceita várias famílias)
const MOMENTS: {
  kicker: string;
  title: string;
  desc: string;
  families: FamilyKey[];
  shape: "slim" | "round" | "square" | "wide";
}[] = [
  {
    kicker: "Manhã",
    title: "Dia de exame",
    desc: "Fresco e discreto, para manteres a cabeça limpa.",
    families: ["citrico", "aquatico"],
    shape: "slim",
  },
  {
    kicker: "Noite",
    title: "Primeiro encontro",
    desc: "Doce e envolvente, sem exageros.",
    families: ["floral"],
    shape: "round",
  },
  {
    kicker: "Fim de semana",
    title: "Noite fora",
    desc: "Intenso e marcante, para ficar na memória.",
    families: ["oriental"],
    shape: "square",
  },
  {
    kicker: "Sempre",
    title: "Domingo em casa",
    desc: "Suave e reconfortante, como uma camisola quente.",
    families: ["amadeirado", "gourmand"],
    shape: "wide",
  },
];

const HOME_FAMILIES: FamilyKey[] = [
  "amadeirado",
  "floral",
  "oriental",
  "citrico",
  "aquatico",
  "verde",
];

const familyHref = (families: FamilyKey[]) =>
  `/catalogo?${families.map((f) => `familia=${encodeURIComponent(FAMILY_STYLES[f].label)}`).join("&")}`;

const sectionTitle = "title text-[clamp(40px,5vw,64px)] leading-[0.95]";

function SeeAll({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-11 items-center gap-2 text-[15px] font-bold hover:text-violeta"
    >
      {children}
      <ArrowIcon size={18} />
    </Link>
  );
}

function toHeroPick(p: CatalogProduct): HeroPick {
  return {
    sapProduct: p.sapProduct,
    bottle: p.info && pickBottleInfo(p.info),
    name: p.name,
    family: p.info?.family ?? "",
    notes: shortNotes(p.info),
    price: p.price !== null ? formatEur(p.price) : "",
  };
}

// Lê o catálogo da loja (SAP + fichas). Se falhar, devolve null e cada secção
// decide o que mostrar. Fica dentro de <Suspense>: o resto da página aparece logo.
async function loadCatalog() {
  // Ler o catálogo no pedido e não no build (o build não deve depender do SAP)
  await connection();
  return getStoreCatalog().catch(() => null);
}

// Hero com um perfume real por mood
async function Hero() {
  const catalog = (await loadCatalog()) ?? [];
  const picks = Object.fromEntries(
    MOODS.map((m) => {
      const p = pickByFamilies(catalog, m.families);
      return [m.key, p ? toHeroPick(p) : null];
    }),
  );
  return <MoodHero picks={picks} />;
}

function Marquee() {
  // gap de 32px entre itens: texto, ✦, texto… (o pr-8 mantém o mesmo espaço na junção das cópias)
  const row = (
    <div className="flex items-center gap-8 pr-8 font-sans text-sm font-semibold tracking-[0.08em] whitespace-nowrap uppercase">
      {MARQUEE.map((t) => (
        <span key={t} className="flex items-center gap-8">
          <span>{t}</span>
          <span className="text-lima">✦</span>
        </span>
      ))}
    </div>
  );
  return (
    // Faixa direita, com a largura toda, colada por baixo do bloco violeta do hero
    <div
      aria-hidden
      className="mt-4 flex h-11 items-center overflow-hidden bg-ink text-white"
    >
      {/* Duas cópias seguidas: a animação desloca 50% e recomeça sem salto. Pára com o
          rato por cima; com prefers-reduced-motion fica parada. */}
      <div className="flex w-max animate-[marquee_40s_linear_infinite] hover:[animation-play-state:paused] motion-reduce:animate-none">
        {row}
        {row}
      </div>
    </div>
  );
}

function Moments() {
  return (
    <section className={`${PAGE} flex flex-col gap-8 pt-16`}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex max-w-[640px] flex-col gap-2.5">
          <h2 className={sectionTitle}>
            Para que momento <Accent>é?</Accent>
          </h2>
          <p className="text-[17px] leading-normal text-muted">
            Escolhe a ocasião e nós tratamos do resto.
          </p>
        </div>
        <SeeAll href="/catalogo">Ver todos os perfumes</SeeAll>
      </div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(260px,100%),1fr))] gap-5">
        {MOMENTS.map((m) => {
          const style = FAMILY_STYLES[m.families[0]];
          return (
            <Link
              key={m.title}
              href={familyHref(m.families)}
              className={`lift flex min-h-[400px] flex-col justify-between gap-4 rounded-[32px] p-7 ${style.tintClass}`}
            >
              <span className="flex flex-col gap-2.5">
                <span className="text-xs font-extrabold tracking-[0.12em] uppercase">
                  {m.kicker}
                </span>
                <span className="font-display text-4xl leading-none font-extrabold tracking-[-0.03em]">
                  {m.title}
                </span>
                <span className="text-[15px] leading-normal text-muted-2">
                  {m.desc}
                </span>
              </span>
              <span className="flex items-end justify-between">
                <Bottle
                  style={{ liquid: style.strong, shape: m.shape }}
                  width={116}
                />
                <span className="flex size-13 items-center justify-center rounded-full bg-ink text-white">
                  <ArrowIcon size={22} />
                </span>
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

// Perfumes marcados "Em destaque" no backoffice. Se nenhum estiver marcado, a
// secção não aparece: a página inicial segue sempre a escolha do backoffice.
async function Featured() {
  const catalog = await loadCatalog();
  if (!catalog) {
    return (
      <section className={`${PAGE} pt-24`}>
        <CatalogError />
      </section>
    );
  }
  const featured = catalog.filter((p) => p.info?.featured).slice(0, 4);
  if (featured.length === 0) return null;
  return (
    <section className={`${PAGE} flex flex-col gap-8 pt-24`}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        {/* Os destaques escolhidos no backoffice (ou pelo Gestor de loja com IA) */}
        <h2 className={sectionTitle}>
          Os mais <Accent>desejados</Accent>
        </h2>
        <SeeAll href="/catalogo">Ver o catálogo</SeeAll>
      </div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(260px,100%),1fr))] gap-6">
        {featured.map((p) => (
          <ProductCard key={p.sapProduct} product={p} />
        ))}
      </div>
    </section>
  );
}

// Exemplo de conversa com o assistente, com um perfume real em stock
async function AssistantExample() {
  const catalog = (await loadCatalog()) ?? [];
  const p = pickByFamilies(catalog, ["oriental", "amadeirado"]);
  if (!p) return null;
  const notes = shortNotes(p.info)
    .toLowerCase()
    .split(" · ")
    .slice(0, 2)
    .join(" e ");
  return (
    <div className="flex max-w-[410px] flex-col gap-3.5 self-start rounded-[24px_24px_24px_6px] bg-white p-5 text-ink">
      <span className="text-base leading-normal">
        Experimenta o <strong>{p.name}</strong>
        {notes && `: ${notes}`}.
      </span>
      <Link
        href={`/produto/${encodeURIComponent(p.sapProduct)}`}
        className={`flex items-center gap-3.5 rounded-[18px] px-3 py-2.5 ${familyStyle(p.info?.family).tintClass}`}
      >
        <Bottle code={p.sapProduct} info={p.info} width={48} />
        <span className="flex flex-auto flex-col gap-0.5">
          <span className="text-base font-extrabold">{p.name}</span>
          <span className="text-[13px] text-muted-2">
            {p.info?.sizeMl} ml{p.price !== null && ` · ${formatEur(p.price)}`}
          </span>
        </span>
        <Pill tone="lima" size="xs">
          Em stock
        </Pill>
      </Link>
    </div>
  );
}

function AssistantPromo() {
  return (
    <section className={`${PAGE} pt-24`}>
      <div className="relative flex flex-wrap items-center gap-12 overflow-hidden rounded-section bg-ink p-[clamp(28px,5vw,64px)] text-white">
        <div
          aria-hidden
          className="absolute -top-35 -right-35 size-110 rounded-full bg-violeta"
        />
        <div
          aria-hidden
          className="absolute -bottom-17 left-[44%] size-35 rounded-full bg-lima"
        />
        <div className="relative flex flex-[1_1_440px] flex-col gap-6">
          <Pill sparkle>Assistente com IA</Pill>
          <h2 className="title text-[clamp(40px,5vw,68px)] leading-[0.95]">
            Não sabes qual escolher?{" "}
            <Accent className="whitespace-nowrap text-lima">
              Pergunta-nos.
            </Accent>
          </h2>
          <p className="max-w-[480px] text-[17px] leading-relaxed text-muted-claro">
            Três perguntas, 30 segundos. O assistente cruza as tuas respostas
            com as notas de cada perfume e só sugere o que está em stock.
          </p>
          <ButtonLink
            href="/assistente"
            variant="lima"
            size="lg"
            className="self-start"
          >
            Começar o quiz
            <ArrowIcon />
          </ButtonLink>
        </div>
        <div className="relative flex flex-[1_1_400px] flex-col gap-3.5">
          {/* Conversa ilustrativa: a pergunta é um exemplo; a resposta usa um perfume real */}
          <div className="max-w-[340px] self-end rounded-[24px_24px_6px_24px] bg-violeta px-5 py-4 text-base leading-normal">
            Quero algo para a noite, amadeirado e não muito doce.
          </div>
          <Suspense fallback={null}>
            <AssistantExample />
          </Suspense>
          <div
            aria-hidden
            className="flex gap-1.5 self-start rounded-full bg-ink-3 px-4.5 py-3.5"
          >
            {[0, 1, 2].map((i) => (
              <span key={i} className="size-2 rounded-full bg-muted-escuro" />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function Families() {
  return (
    <section className={`${PAGE} flex flex-col gap-8 pt-24`}>
      <h2 className={sectionTitle}>
        Explora por <Accent>família</Accent>
      </h2>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(180px,100%),1fr))] gap-4">
        {HOME_FAMILIES.map((key) => {
          const f = FAMILY_STYLES[key];
          return (
            <Link
              key={key}
              href={familyHref([key])}
              className={`lift flex min-h-[220px] flex-col justify-between gap-4 rounded-card p-5.5 ${f.tintClass}`}
            >
              <span
                aria-hidden
                className="size-15 rounded-full"
                style={{
                  background: f.strong,
                  boxShadow: `26px -12px 0 -14px ${f.strong}`,
                }}
              />
              <span className="flex flex-col gap-1.5">
                <span className="font-display text-2xl font-extrabold tracking-[-0.02em]">
                  {f.label}
                </span>
                <span className="text-[13px] leading-snug text-muted-2">
                  {f.notes}
                </span>
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

export default function Home() {
  return (
    <>
      {/* Cortina de entrada por cima da loja; a loja renderiza já por baixo (e os pedidos
          ao catálogo não esperam por ela). O único h1 da página está na cortina. */}
      <EntryCurtain>
        {/* Enquanto o catálogo carrega, o hero aparece já, sem o cartão do perfume */}
        <Suspense fallback={<MoodHero picks={{}} />}>
          <Hero />
        </Suspense>
        <Marquee />
        <Moments />
        <Suspense fallback={null}>
          <Featured />
        </Suspense>
        <AssistantPromo />
        <Families />
      </EntryCurtain>
    </>
  );
}
