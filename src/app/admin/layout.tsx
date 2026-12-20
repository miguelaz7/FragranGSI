import { Suspense } from "react";
import { AdminSidebar } from "@/components/admin/AdminSidebar";
import { AnalystProvider } from "@/components/admin/AnalystProvider";
import { AnalystWidget } from "@/components/admin/AnalystWidget";

// Layout do backoffice (fundo névoa, barra lateral escura).
// O backoffice não tem login (decisão do grupo, 20/12): a app corre só em localhost para a
// apresentação. Num ambiente real ficaria reservado a utilizadores com User.role = "admin".
export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    // O AnalystProvider guarda as conversas do Analista IA para todo o backoffice
    <AnalystProvider>
      <div className="flex min-h-screen flex-wrap bg-nevoa text-ink print:bg-white">
        {/* Na impressão (ex.: fatura) só sai o conteúdo da página */}
        <div className="contents print:hidden">
          <AdminSidebar />
        </div>
        {/* pb-20: espaço para o separador do Analista IA não tapar o fim da página */}
        <main className="flex min-w-0 flex-[999_1_560px] flex-col gap-5 px-[clamp(16px,3vw,40px)] pt-7 pb-20 print:p-0">
          {children}
        </main>
      </div>
      <div className="print:hidden">
        <Suspense>
          <AnalystWidget />
        </Suspense>
      </div>
    </AnalystProvider>
  );
}
