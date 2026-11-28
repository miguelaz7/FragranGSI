"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { sidebarItem } from "./ui";

// Link da barra lateral do backoffice, a lima quando é a página atual.
// É um Client Component só porque precisa de saber o URL atual (usePathname).
export function AdminSidebarLink({ href, children }: { href: string; children: React.ReactNode }) {
  const pathname = usePathname();
  const active = href === "/admin" ? pathname === "/admin" : pathname.startsWith(href);
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`${sidebarItem} ${active ? "bg-lima font-bold text-ink" : "font-semibold text-muted-claro hover:bg-ink-3 hover:text-white"}`}
    >
      {children}
    </Link>
  );
}
