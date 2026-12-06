import { Header } from "@/components/loja/Header";
import { Footer } from "@/components/loja/Footer";

// Layout de todas as páginas da loja (fundo branco, visual "pop").
// O backoffice (/admin) tem o seu próprio layout claro.
export default function LojaLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-screen flex-col bg-white text-ink">
      {/* Na impressão (ex.: fatura) só sai o conteúdo da página */}
      <div className="print:hidden">
        <Header />
      </div>
      {/* Sem margens: cada página usa PAGE (lib/design.ts) e as faixas podem ocupar a largura toda */}
      <main className="flex w-full flex-1 flex-col">{children}</main>
      <div className="print:hidden">
        <Footer />
      </div>
    </div>
  );
}
