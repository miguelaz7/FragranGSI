// Links da navegação principal da loja (cabeçalho). Num ficheiro à parte porque
// são usados por um Server Component (Header) e por um Client Component (HeaderNav).
// Classes dos links (partilhadas pelo Header, servidor, e pelo HeaderNav, cliente)
export const navPill = "inline-flex min-h-11 items-center rounded-full px-3.5 hover:text-violeta";
export const assistantPill = "btn-lift inline-flex min-h-11 items-center gap-1.5 rounded-full bg-lima px-4 text-ink";

export const NAV_ITEMS = [
  { href: "/catalogo", label: "Perfumes", gender: null },
  { href: "/catalogo?genero=mulher", label: "Mulher", gender: "mulher" },
  { href: "/catalogo?genero=homem", label: "Homem", gender: "homem" },
  { href: "/catalogo?genero=unissexo", label: "Unissexo", gender: "unissexo" },
  { href: "/assistente", label: "Descobre o teu perfume", gender: null },
] as const;
