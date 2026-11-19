import type { Metadata } from "next";
import Link from "next/link";
import { CustomerForm } from "@/components/admin/CustomerForm";

export const metadata: Metadata = { title: "Novo cliente" };

export default function NovoClientePage() {
  return (
    <>
      <div className="flex flex-col gap-1">
        <Link href="/admin/clientes" className="inline-flex min-h-11 items-center self-start text-sm font-bold text-link hover:underline">← Clientes</Link>
        <h1 className="font-display text-[40px] leading-tight font-extrabold tracking-[-0.04em]">Novo cliente</h1>
        <span className="max-w-[640px] text-sm text-muted">
          O cliente é criado no Moloni e ativado no SAP. Depois de ativo, não se apaga do SAP.
        </span>
      </div>
      <section className="rounded-3xl bg-white p-6">
        <CustomerForm />
      </section>
    </>
  );
}
