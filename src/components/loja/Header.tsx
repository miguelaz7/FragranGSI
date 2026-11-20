import Link from "next/link";
import Form from "next/form";
import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth";
import { getCartCount } from "@/lib/cart";
import { NAV_ITEMS, assistantPill, navPill } from "@/lib/nav";
import { BagIcon, SearchIcon, SparkleIcon, UserIcon } from "@/components/ui/icons";
import { HeaderNav } from "./HeaderNav";
import { Logo } from "./Logo";

export { Logo };

async function CartCount() {
  const count = await getCartCount();
  return (
    <>
      <span className="sr-only">, {count} {count === 1 ? "artigo" : "artigos"}</span>
      <span aria-hidden className="flex h-7 min-w-7 items-center justify-center rounded-full bg-lima px-1.5 text-[13px] font-extrabold text-ink">
        {count}
      </span>
    </>
  );
}

// Ponto violeta no ícone da conta quando há sessão iniciada
async function SessionDot() {
  const user = await getCurrentUser();
  if (!user) return null;
  return (
    <>
      <span aria-hidden className="absolute top-1 right-1 size-2.5 rounded-full bg-violeta ring-2 ring-white inicio:ring-noite" />
      <span className="sr-only">, sessão iniciada</span>
    </>
  );
}

export function Header() {
  return (
    <>
      <div className="bg-ink px-4 py-2.5 inicio:border-b inicio:border-white/10 inicio:bg-noite text-center text-[13px] font-medium text-white">
        Stock atualizado ao minuto · Fatura no teu email logo após o pagamento · Devoluções na tua conta
      </div>
      <header className="flex flex-wrap inicio:bg-noite inicio:text-white items-center justify-between gap-x-8 gap-y-3 px-[clamp(16px,3vw,40px)] py-4">
        <Link href="/" aria-label="fragranGSI, página inicial">
          <Logo accent="text-violeta inicio:text-lima" />
        </Link>

        <nav aria-label="Principal" className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[15px] font-semibold inicio:[&_a:not(.bg-lima):hover]:text-lima">
          {/* Enquanto o URL não é conhecido (páginas dinâmicas), mostra os links sem realce */}
          <Suspense
            fallback={NAV_ITEMS.map((item) =>
              item.href === "/assistente" ? (
                <Link key={item.href} href={item.href} className={assistantPill}><SparkleIcon />{item.label}</Link>
              ) : (
                <Link key={item.href} href={item.href} className={navPill}>{item.label}</Link>
              ),
            )}
          >
            <HeaderNav />
          </Suspense>
        </nav>

        <div className="flex items-center gap-2">
          {/* Pesquisa: abre o catálogo com ?q=… (o filtro já existe no catálogo) */}
          <Form action="/catalogo" role="search" className="hidden h-11 items-center gap-2 rounded-full bg-nevoa px-4 text-muted sm:flex inicio:bg-white/10 inicio:text-muted-escuro">
            <label htmlFor="pesquisa" className="sr-only">Pesquisar</label>
            <SearchIcon size={18} />
            <input
              id="pesquisa"
              type="search"
              name="q"
              placeholder="Perfume ou nota…"
              className="w-40 border-0 bg-transparent text-sm text-ink placeholder:text-muted focus:outline-none inicio:text-white inicio:placeholder:text-muted-escuro"
            />
          </Form>
          <Link href="/catalogo" aria-label="Pesquisar" className="flex size-11 items-center justify-center rounded-full bg-nevoa sm:hidden inicio:bg-white/10">
            <SearchIcon />
          </Link>
          <Link href="/conta" className="relative flex size-11 items-center justify-center rounded-full bg-nevoa hover:text-violeta inicio:bg-white/10 inicio:hover:text-lima">
            <span className="sr-only">A minha conta</span>
            <UserIcon />
            <Suspense>
              <SessionDot />
            </Suspense>
          </Link>
          <Link href="/carrinho" className="btn-lift flex h-11 items-center gap-2 rounded-full bg-ink pr-2 pl-4 text-sm font-bold text-white hover:text-white inicio:bg-white inicio:text-ink inicio:hover:text-ink">
            <BagIcon size={18} />
            Carrinho
            {/* O contador lê o cookie do carrinho: fica à parte para o resto do cabeçalho ser estático */}
            <Suspense fallback={<span aria-hidden className="h-7 min-w-7" />}>
              <CartCount />
            </Suspense>
          </Link>
        </div>
      </header>
    </>
  );
}
