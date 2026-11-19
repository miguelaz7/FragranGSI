import { connection } from "next/server";
import { db } from "@/lib/db";
import { createDemoData, removeDemoData } from "@/app/admin/demo-actions";

// Aviso + botões dos dados de demonstração. Mostrado no dashboard e no analista,
// para nunca se confundir números fictícios com vendas reais.
export async function DemoDataNotice({ offerCreate = false }: { offerCreate?: boolean }) {
  await connection();
  const [demo, real] = await Promise.all([
    db.order.count({ where: { isDemo: true } }),
    db.order.count({ where: { isDemo: false } }),
  ]);

  if (demo > 0) {
    return (
      <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] bg-citrico-tint px-5 py-3.5 text-sm">
        <span>
          <strong>Dados de demonstração:</strong> {demo} encomendas fictícias estão incluídas nos números
          {real > 0 ? ` (e ${real} reais)` : ""}.
        </span>
        <form action={removeDemoData}>
          <button type="submit" className="btn-lift h-10 cursor-pointer rounded-full border-2 border-ink px-4 text-[13px] font-bold">Apagar dados de demonstração</button>
        </form>
      </div>
    );
  }

  if (offerCreate && real === 0) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] bg-white px-5 py-3.5 text-sm">
        <span className="text-muted">Ainda não há vendas. Para experimentar o dashboard e o analista, podes gerar 30 dias de encomendas fictícias.</span>
        <form action={createDemoData}>
          <button type="submit" className="btn-lift h-10 cursor-pointer rounded-full bg-ink px-4 text-[13px] font-bold text-white">Gerar dados de demonstração</button>
        </form>
      </div>
    );
  }
  return null;
}
