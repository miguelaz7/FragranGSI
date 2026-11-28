import type { ReactNode } from "react";

// Palavra de destaque nos títulos: Instrument Serif itálico.
// Ex.: <h2 className="title …">Os mais <Accent>desejados</Accent></h2>
export function Accent({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <span className={`font-accent font-normal italic tracking-[-0.02em] ${className}`}>{children}</span>;
}
