import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";
import { CustomerForm } from "@/components/admin/CustomerForm";
import { CustomerPasswordForm } from "@/components/admin/CustomerPasswordForm";
import { db } from "@/lib/db";

export const metadata: Metadata = { title: "Cliente" };

const card = "flex flex-col gap-4 rounded-3xl bg-white p-6";

export default function ClientePage({ params }: PageProps<"/admin/clientes/[id]">) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">A carregar…</p>}>
      <Customer params={params} />
    </Suspense>
  );
}

async function Customer({ params }: Pick<PageProps<"/admin/clientes/[id]">, "params">) {
  await connection();
  const { id } = await params;
  const customer = await db.user.findUnique({ where: { id } });
  if (!customer || customer.isDemo) notFound();

  return (
    <>
      <div className="flex flex-col gap-1">
        <Link href="/admin/clientes" className="inline-flex min-h-11 items-center self-start text-sm font-bold text-link hover:underline">← Clientes</Link>
        <h1 className="font-display text-[40px] leading-tight font-extrabold tracking-[-0.04em]">{customer.name}</h1>
        <span className="text-sm text-muted">
          Moloni {customer.moloniCustomerId ?? "—"} · SAP {customer.sapBusinessPartner ?? (customer.sapDraftUuid ? "em rascunho" : "—")}
        </span>
      </div>
      <section className={card}>
        <div>
          <h2 className="font-display text-xl font-extrabold">Dados do cliente</h2>
          <p className="text-sm text-muted">Ao guardar, as alterações seguem para o Moloni e para o SAP. O SAP não recebe o email nem o NIF.</p>
        </div>
        <CustomerForm
          customer={{ id: customer.id, name: customer.name, email: customer.email, nif: customer.nif, address: customer.address, postalCode: customer.postalCode, city: customer.city }}
        />
      </section>
      <section className={card}>
        <div>
          <h2 className="font-display text-xl font-extrabold">Acesso à loja</h2>
          <p className="text-sm text-muted">
            {customer.passwordHash ? "Este cliente tem acesso. Definir uma palavra-passe nova termina as sessões dele." : "Este cliente ainda não tem acesso: define uma palavra-passe para poder entrar."}
          </p>
        </div>
        <CustomerPasswordForm id={customer.id} />
      </section>
    </>
  );
}
