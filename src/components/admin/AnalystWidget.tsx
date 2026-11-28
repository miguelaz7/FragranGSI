"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";
import { useAnalyst } from "./AnalystProvider";
import { AnalystChat, ConversationBar } from "./AnalystChat";

const noSubscribe = () => () => {};

// Separador flutuante do Analista IA, presente em todas as páginas do backoffice.
// Minimizado = só o separador; aberto = painel com a conversa. Na página
// /admin/analista não aparece (lá a conversa já ocupa o ecrã).
export function AnalystWidget() {
  const pathname = usePathname();
  const analyst = useAnalyst();
  const { setOpen } = analyst;
  // O widget está num <Suspense> e pode hidratar depois de o AnalystProvider já ter lido
  // as conversas do localStorage. Enquanto hidrata, desenha o mesmo que o servidor
  // (separador fechado, sem título); logo a seguir mostra o estado guardado.
  const hydrated = useSyncExternalStore(noSubscribe, () => true, () => false);
  const open = hydrated && analyst.open;
  const active = hydrated ? analyst.active : null;
  const loading = hydrated && analyst.loading;
  if (pathname.startsWith("/admin/analista")) return null;

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed right-6 bottom-0 z-40 flex h-12 cursor-pointer items-center gap-2 rounded-t-2xl bg-ink px-5 text-sm font-bold text-white shadow-lg"
      >
        ✦ Analista IA
        {active && <span className="max-w-[180px] truncate font-normal text-white/70">· {active.title}</span>}
        {loading && <span className="font-normal text-white/70">· a responder…</span>}
      </button>
    );
  }

  return (
    <section
      aria-label="Analista IA"
      className="fixed right-6 bottom-0 z-40 flex h-[min(620px,calc(100vh-2rem))] w-[min(440px,calc(100vw-2rem))] flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl"
    >
      <header className="flex items-center justify-between gap-2 bg-ink px-4 py-2.5 text-white">
        <span className="text-sm font-bold"><span className="text-lima">✦</span> Analista IA</span>
        <div className="flex items-center gap-1">
          <Link href="/admin/analista" title="Abrir em ecrã inteiro" className="flex h-8 items-center px-2 text-[13px] hover:underline">
            Ecrã inteiro ↗
          </Link>
          <button type="button" onClick={() => setOpen(false)} title="Minimizar" aria-label="Minimizar" className="flex size-8 items-center justify-center text-lg hover:bg-white/10">
            –
          </button>
        </div>
      </header>
      <div className="border-b-2 border-nevoa px-4 py-2.5">
        <ConversationBar compact />
      </div>
      <AnalystChat compact />
    </section>
  );
}
