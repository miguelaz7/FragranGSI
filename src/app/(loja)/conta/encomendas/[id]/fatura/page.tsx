import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth";
import { PAGE } from "@/lib/design";
import { InvoicePage } from "@/components/InvoicePage";

export const metadata: Metadata = { title: "Fatura" };

// Fatura de uma encomenda do cliente com sessão (dados lidos do SAP).
type Params = Promise<{ id: string }>;

export default function FaturaPage({ params }: { params: Params }) {
  return (
    <div className={`${PAGE} py-8 print:p-0`}>
      <Suspense fallback={<p className="text-muted">A ler a fatura do SAP…</p>}>
        <Fatura params={params} />
      </Suspense>
    </div>
  );
}

async function Fatura({ params }: { params: Params }) {
  const user = await getCurrentUser();
  if (!user) redirect("/conta");
  return <InvoicePage orderId={Number((await params).id)} ownerId={user.id} />;
}
