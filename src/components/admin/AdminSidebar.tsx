import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { Logo } from "@/components/loja/Logo";
import { SparkleIcon } from "@/components/ui/icons";
import { AdminSidebarLink } from "./AdminSidebarLink";
import { sidebarItem } from "./ui";

// Ícones da barra lateral (traço 2px, como nos mockups)
const paths: Record<string, React.ReactNode> = {
  dashboard: (
    <>
      <rect x="3" y="3" width="7" height="7" rx="2" /><rect x="14" y="3" width="7" height="7" rx="2" />
      <rect x="3" y="14" width="7" height="7" rx="2" /><rect x="14" y="14" width="7" height="7" rx="2" />
    </>
  ),
  analista: <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" />,
  produtos: (<><path d="M9 3h6v3H9z" /><path d="M8 6h8l1 3v10a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V9z" /></>),
  encomendas: (<><path d="M3 7l9-4 9 4-9 4-9-4z" /><path d="M3 7v10l9 4 9-4V7" /><path d="M12 11v10" /></>),
  clientes: (
    <>
      <circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c1-3.5 3.5-5.5 6.5-5.5s5.5 2 6.5 5.5" />
      <path d="M16 4.5a3.5 3.5 0 0 1 0 7" /><path d="M18 14.8c1.8.8 3 2.6 3.5 5.2" />
    </>
  ),
  faturas: (<><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" /><path d="M9 8h6M9 12h6" /></>),
  devolucoes: (<><path d="M9 14l-5-5 5-5" /><path d="M4 9h11a5 5 0 0 1 0 10h-3" /></>),
  integracao: (
    <>
      <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
      <path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
    </>
  ),
};

function Icon({ name }: { name: string }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0">
      {paths[name]}
    </svg>
  );
}

// Secções do backoffice. As que ainda não existem aparecem desativadas.
const items = [
  { href: "/admin", label: "Dashboard", icon: "dashboard", ready: true },
  { href: "/admin/analista", label: "Analista IA", icon: "analista", ready: true },
  { href: "/admin/produtos", label: "Produtos", icon: "produtos", ready: true },
  { href: "/admin/encomendas", label: "Encomendas", icon: "encomendas", ready: true },
  { href: "/admin/clientes", label: "Clientes", icon: "clientes", ready: true },
  { href: "/admin/faturas", label: "Faturas", icon: "faturas", ready: false },
  { href: "/admin/devolucoes", label: "Devoluções", icon: "devolucoes", ready: false },
  { href: "/admin/integracao", label: "Integração", icon: "integracao", ready: true },
];

// Nº de erros de integração por resolver (lido a cada pedido)
async function ErrorBadge() {
  await connection();
  const errors = await db.integrationLog.count({ where: { status: "Erro" } });
  if (errors === 0) return null;
  return (
    <span
      aria-label={`${errors} erros`}
      className="ml-auto flex h-6 min-w-6 items-center justify-center rounded-full bg-floral px-1.5 text-xs font-extrabold text-ink"
    >
      {errors}
    </span>
  );
}

export function AdminSidebar() {
  return (
    <nav aria-label="Backoffice" className="flex max-w-[272px] flex-[1_1_240px] flex-col gap-1 bg-ink px-4 py-6 text-white">
      <div className="flex items-center justify-between gap-2 px-2.5 pt-1 pb-6">
        <Link href="/admin" aria-label="Backoffice, dashboard">
          <Logo className="text-[26px]" accent="text-lima" />
        </Link>
        <span className="rounded-full bg-ink-3 px-2.5 py-1 text-[11px] font-extrabold tracking-[0.1em] text-muted-claro uppercase">Admin</span>
      </div>

      {items.map((item) =>
        item.ready ? (
          // O AdminSidebarLink lê o URL atual; enquanto não o sabe (ex.: rotas com
          // parâmetros), mostra o link simples, sem realce
          <Suspense
            key={item.href}
            fallback={
              <Link href={item.href} className={`${sidebarItem} font-semibold text-muted-claro`}>
                <Icon name={item.icon} />
                {item.label}
              </Link>
            }
          >
            <AdminSidebarLink href={item.href}>
              <Icon name={item.icon} />
              {item.label}
              {/* Nº de erros por resolver ao lado de "Integração" */}
              {item.href === "/admin/integracao" && (
                <Suspense>
                  <ErrorBadge />
                </Suspense>
              )}
            </AdminSidebarLink>
          </Suspense>
        ) : (
          <span key={item.href} aria-disabled className={`${sidebarItem} cursor-default font-semibold text-[#6E6680]`} title="Em breve">
            <Icon name={item.icon} />
            {item.label}
          </span>
        ),
      )}

      <div className="mt-6 flex flex-col gap-1.5 rounded-[18px] bg-ink-2 p-3.5">
        <span className="inline-flex items-center gap-1.5 text-[13px] font-extrabold text-lima">
          <SparkleIcon />
          Analista IA ativo
        </span>
        <span className="text-[13px] leading-snug text-muted-claro">Responde sobre vendas, stock e integrações. Abre-o no separador em baixo.</span>
      </div>
      <Link href="/" className={`${sidebarItem} text-sm text-muted-claro hover:bg-ink-3 hover:text-white`}>↗ Ver a loja</Link>
    </nav>
  );
}
