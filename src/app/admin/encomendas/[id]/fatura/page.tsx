import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { InvoicePage } from "@/components/InvoicePage";

export const metadata: Metadata = { title: "Fatura" };

// Fatura de uma encomenda, no backoffice (dados lidos do SAP).
type Params = Promise<{ id: string }>;

export default function FaturaAdminPage({ params }: { params: Params }) {
  return (
    <>
      <Link href="/admin/encomendas" className="inline-flex min-h-11 items-center self-start text-sm font-bold text-link hover:underline print:hidden">← Encomendas</Link>
      <Suspense fallback={<p className="text-muted">A ler a fatura do SAP…</p>}>
        <Fatura params={params} />
      </Suspense>
    </>
  );
}

async function Fatura({ params }: { params: Params }) {
  return <InvoicePage orderId={Number((await params).id)} />;
}
