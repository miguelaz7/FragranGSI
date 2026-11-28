import Link from "next/link";
import { Logo } from "./Logo";

const columns = [
  { title: "Loja", links: [
    { href: "/catalogo", label: "Todos os perfumes" },
    { href: "/assistente", label: "Descobre o teu perfume" },
    { href: "/catalogo", label: "Novidades" }, // TODO: ainda não há ordenação por novidade
  ] },
  // TODO: páginas de ajuda ainda não existem
  { title: "Ajuda", links: [
    { href: "#", label: "Envios" },
    { href: "#", label: "Devoluções" },
    { href: "#", label: "Contactos" },
  ] },
  { title: "Conta", links: [
    { href: "/conta", label: "Entrar" },
    { href: "/conta", label: "As minhas encomendas" },
  ] },
];

export function Footer() {
  return (
    <footer className="mt-30 bg-ink px-[clamp(16px,3vw,40px)] pt-18 pb-10 text-white">
      <div className="mx-auto flex max-w-[1320px] flex-col gap-14">
        <div className="flex flex-wrap justify-between gap-12">
          <div className="flex max-w-[480px] flex-[1_1_360px] flex-col gap-4.5">
            <span className="font-display text-[34px] leading-[1.05] font-extrabold tracking-[-0.03em]">
              Lançamentos e novidades, primeiro para ti.
            </span>
            {/* TODO: a newsletter ainda não está ligada a nada (não guarda o email) */}
            <form className="flex flex-wrap gap-2">
              <label htmlFor="news-email" className="sr-only">O teu email</label>
              <input
                id="news-email"
                type="email"
                placeholder="o-teu@email.pt"
                className="h-13 min-w-0 flex-[1_1_220px] rounded-full border border-ink-line bg-ink-2 px-5 text-[15px] text-white placeholder:text-muted-escuro"
              />
              <button type="button" className="btn-lift h-13 rounded-full bg-lima px-6 text-[15px] font-bold text-ink">Subscrever</button>
            </form>
          </div>
          <div className="flex flex-wrap gap-12">
            {columns.map((col) => (
              <nav key={col.title} aria-label={col.title} className="flex flex-col gap-3 text-[15px]">
                <span className="text-xs font-bold tracking-[0.12em] text-muted-escuro uppercase">{col.title}</span>
                {col.links.map((l) => (
                  <Link key={l.label} href={l.href} className="hover:text-lima">{l.label}</Link>
                ))}
              </nav>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-end justify-between gap-6 border-t border-ink-line pt-8">
          <Logo className="text-[clamp(64px,11vw,168px)] leading-[0.82] tracking-[-0.06em]" accent="text-lima" />
          <span className="text-[13px] text-muted-escuro">Projeto académico IAIE · UMinho 2026/27</span>
        </div>
      </div>
    </footer>
  );
}
