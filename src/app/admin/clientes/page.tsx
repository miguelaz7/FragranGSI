import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { DeleteCustomerButton } from "@/components/admin/DeleteCustomerButton";
import { SortLink, ariaSort, tableHead } from "@/components/admin/ui";
import { db } from "@/lib/db";
import type { User } from "@/generated/prisma/client";
import { parseSort, sortRows, type Sort } from "@/lib/sort";

export const metadata: Metadata = { title: "Clientes" };

const button = "btn-lift flex h-11 cursor-pointer items-center rounded-full bg-ink px-5 text-sm font-bold text-white";
const badge = "rounded-full px-2.5 py-1 text-xs font-extrabold whitespace-nowrap";
const ok = `${badge} bg-entregue-bg text-entregue`;
const waiting = `${badge} bg-pendente-bg text-pendente`;
const failed = `${badge} bg-erro-bg text-erro`;

type Search = Promise<{ criado?: string; apagado?: string; parceiro?: string; ordem?: string; dir?: string }>;

// Colunas que se podem ordenar. "recentes" (data de criação) é a ordem por defeito e não tem cabeçalho.
const SORTS = {
  recentes: { label: "Criação", value: (c: User) => c.createdAt.getTime() },
  nome: { label: "Nome", value: (c: User) => c.name },
  email: { label: "Email", value: (c: User) => c.email },
  nif: { label: "NIF", value: (c: User) => c.nif },
  localidade: { label: "Localidade", value: (c: User) => c.city },
  sap: { label: "SAP", value: (c: User) => c.sapBusinessPartner },
  acesso: { label: "Acesso à loja", value: (c: User) => (c.passwordHash ? 0 : 1) },
} satisfies Record<string, { label: string; value: (c: User) => string | number | null }>;
type SortKey = keyof typeof SORTS;
const COLUMNS: SortKey[] = ["nome", "email", "nif", "localidade", "sap", "acesso"];

const sortHref = (s: Sort) => `/admin/clientes?ordem=${s.key}&dir=${s.dir}`;

export default function ClientesPage({ searchParams }: { searchParams: Search }) {
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-[40px] leading-tight font-extrabold tracking-[-0.04em]">Clientes</h1>
          <span className="text-sm text-muted">
            Cada cliente é criado e ativado no SAP. Se a ativação falhar, fica em rascunho no SAP.
          </span>
        </div>
        <Link href="/admin/clientes/novo" className={button}>Novo cliente</Link>
      </div>
      <Suspense>
        <Result searchParams={searchParams} />
      </Suspense>
      <Suspense fallback={<p className="text-sm text-muted">A ler clientes…</p>}>
        <CustomerTable searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Result({ searchParams }: { searchParams: Search }) {
  const { criado, apagado, parceiro } = await searchParams;
  if (apagado) {
    return (
      <p role="status" className="rounded-[20px] bg-entregue-bg p-4 text-sm font-semibold text-entregue">
        Cliente apagado da loja.
        {parceiro && ` O parceiro ${parceiro} continua no SAP: já estava ativo e não se apaga por API.`}
      </p>
    );
  }
  if (!criado) return null;
  return (
    <p role="status" className="rounded-[20px] bg-entregue-bg p-4 text-sm font-semibold text-entregue">
      Cliente guardado. O robô está a criá-lo no SAP (cerca de 1 min); o nº de parceiro aparece na lista quando acabar.
      Acompanha no <Link href="/admin/integracao" className="underline">monitor de integração</Link>.
    </p>
  );
}

async function CustomerTable({ searchParams }: { searchParams: Search }) {
  await connection();
  const { ordem, dir } = await searchParams;
  const sort = parseSort<SortKey>(ordem, dir, Object.keys(SORTS) as SortKey[], { key: "recentes", dir: "desc" });
  const customers = sortRows(
    await db.user.findMany({ where: { isDemo: false, role: "customer" } }),
    SORTS[sort.key].value,
    sort.dir,
  );

  if (customers.length === 0) return <p className="text-sm text-muted">Ainda não há clientes.</p>;

  return (
    <div className="overflow-x-auto rounded-3xl bg-white p-2">
      <table className="w-full min-w-[1080px] text-left text-sm">
        <thead className={tableHead}>
          <tr className="border-b-2 border-nevoa">
            {COLUMNS.map((k) => (
              <th key={k} aria-sort={ariaSort(sort, k)} className="px-4 py-3 font-bold">
                <SortLink label={SORTS[k].label} col={k} sort={sort} href={sortHref} />
              </th>
            ))}
            <th className="px-4 py-3"><span className="sr-only">Ações</span></th>
          </tr>
        </thead>
        <tbody>
          {customers.map((c) => (
            <tr key={c.id} className="border-b-2 border-nevoa transition-colors last:border-0 hover:bg-[#F7F4FF]">
              <td className="px-4 py-3 font-semibold">{c.name}</td>
              <td className="px-4 py-3">{c.email}</td>
              <td className="px-4 py-3 tabular-nums">{c.nif ?? "—"}</td>
              <td className="px-4 py-3">{c.city ?? "—"}</td>
              <td className="px-4 py-3">
                {c.sapBusinessPartner ? (
                  <span className={ok}>{c.sapBusinessPartner}</span>
                ) : (
                  <span className={failed}>Por criar (ver monitor)</span>
                )}
              </td>
              <td className="px-4 py-3">
                {c.passwordHash ? <span className={ok}>Com acesso</span> : <span className={waiting}>Sem acesso</span>}
              </td>
              <td className="flex items-center justify-end gap-4 px-4 py-3">
                <Link href={`/admin/clientes/${c.id}`} className="btn-lift inline-flex h-9 items-center rounded-full bg-nevoa px-4 text-[13px] font-bold">Editar</Link>
                <DeleteCustomerButton id={c.id} name={c.name} sapBusinessPartner={c.sapBusinessPartner} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
