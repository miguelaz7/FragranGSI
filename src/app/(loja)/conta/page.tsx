import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LoginForm, PasswordForm, ProfileForm, RegisterForm } from "@/components/loja/AccountForms";
import type { User } from "@/generated/prisma/client";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatEur } from "@/lib/format";
import { PAGE } from "@/lib/design";
import { Bottle } from "@/components/ui/Bottle";
import { Pill } from "@/components/ui/Pill";
import { Accent } from "@/components/ui/Title";
import { logout } from "./actions";

export const metadata: Metadata = { title: "A minha conta" };

const card = "flex flex-col gap-5 rounded-[32px] border-2 border-linha-2 p-6 sm:p-8";
const cardTitle = "font-display text-[26px] font-extrabold tracking-[-0.02em]";

// Estado logístico → cor da pill (as mesmas do backoffice)
const STATUS_TONE: Record<string, "pendente" | "enviada" | "entregue"> = { Pendente: "pendente", Enviada: "enviada", Entregue: "entregue" };

const CheckIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
);

export default function ContaPage({ searchParams }: PageProps<"/conta">) {
  return (
    <div className={`${PAGE} pt-2`}>
      <Suspense fallback={<p className="py-10 text-muted">A carregar…</p>}>
        <Account searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Account({ searchParams }: Pick<PageProps<"/conta">, "searchParams">) {
  const { modo, voltar, bemvindo } = await searchParams;
  const user = await getCurrentUser();

  if (user) {
    if (voltar === "checkout") redirect("/checkout");
    return <Dashboard user={user} welcome={bemvindo === "1"} />;
  }
  return <SignIn creating={modo === "criar"} voltar={voltar === "checkout" ? "checkout" : ""} />;
}

function SignIn({ creating, voltar }: { creating: boolean; voltar: string }) {
  const query = voltar ? `&voltar=${voltar}` : "";
  // Separadores "Entrar" / "Criar conta": são links (o modo fica no URL)
  const tab = (href: string, active: boolean, label: string) => (
    <Link
      href={href}
      scroll={false}
      aria-current={active ? "page" : undefined}
      className={`flex h-12 flex-1 items-center justify-center rounded-full text-[15px] font-extrabold ${active ? "bg-white shadow-[0_4px_12px_-6px_rgba(22,18,29,0.35)]" : "hover:text-violeta"}`}
    >
      {label}
    </Link>
  );

  return (
    <div className="flex flex-wrap gap-4 py-2">
      {/* Painel decorativo; no telemóvel fica depois do formulário */}
      <div className="relative order-2 flex min-h-[620px] flex-[1_1_520px] flex-col justify-end gap-8 overflow-hidden rounded-section bg-violeta p-[clamp(28px,4vw,56px)] text-white lg:order-1">
        <div aria-hidden className="relative flex h-[330px] items-end justify-center">
          <div className="absolute bottom-0 left-1/2 -ml-[150px] size-[300px] rounded-full bg-lima" />
          <Bottle liquid="#FF4F9A" shape="round" cap="#E9C46A" width={140} simple className="relative -mr-6.5 -rotate-12" />
          <div className="relative animate-float"><Bottle liquid="#FF7A1A" shape="square" width={200} /></div>
          <Bottle liquid="#2BB3F0" shape="slim" width={126} simple className="relative -ml-6.5 rotate-10" />
        </div>
        <div className="relative flex flex-col gap-4.5">
          <h2 className="title text-[clamp(36px,4vw,56px)] leading-[0.95]">Tudo o que compras, <Accent>num só sítio.</Accent></h2>
          <ul className="flex flex-col gap-2.5 text-base">
            {/* TODO: as devoluções na conta ainda não existem (API de devoluções do SAP inativa) */}
            {["Encomendas e faturas sempre à mão", "Devoluções em poucos cliques", "Checkout mais rápido com os teus dados"].map((t) => (
              <li key={t} className="flex items-center gap-3">
                <span aria-hidden className="flex size-6.5 shrink-0 items-center justify-center rounded-full bg-lima text-ink"><CheckIcon /></span>
                {t}
              </li>
            ))}
          </ul>
        </div>
      </div>

      <section className="order-1 flex flex-[1_1_480px] items-center justify-center p-[clamp(16px,4vw,56px)] lg:order-2">
        <div className="flex w-full max-w-[440px] flex-col gap-6">
          <nav aria-label="Entrar ou criar conta" className="flex gap-1.5 rounded-full bg-nevoa p-1.5">
            {tab(`/conta?modo=entrar${query}`, !creating, "Entrar")}
            {tab(`/conta?modo=criar${query}`, creating, "Criar conta")}
          </nav>
          <div className="flex flex-col gap-2">
            <h1 className="title text-5xl leading-[0.95]">
              {creating ? <>Cria a tua <Accent>conta</Accent></> : <>Olá de <Accent>novo!</Accent></>}
            </h1>
            {voltar && <p className="text-muted">O teu carrinho fica guardado. Entra para finalizar a compra.</p>}
          </div>
          {creating ? <RegisterForm voltar={voltar} /> : <LoginForm voltar={voltar} />}
        </div>
      </section>
    </div>
  );
}

async function Dashboard({ user, welcome }: { user: User; welcome: boolean }) {
  const orders = await db.order.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 20 });
  const firstName = user.name.split(/\s+/)[0];

  return (
    <div className="flex flex-col gap-8 py-6">
      <div className="flex flex-wrap items-end justify-between gap-4 rounded-section bg-nevoa p-[clamp(24px,4vw,48px)]">
        <div className="flex flex-col gap-2">
          <h1 className="title text-[clamp(48px,6vw,84px)] tracking-[-0.05em]">Olá, <Accent>{firstName}!</Accent></h1>
          {welcome && <p role="status" className="font-semibold text-em-stock">A tua conta foi criada.</p>}
        </div>
        <form action={logout}>
          <button type="submit" className="btn-lift h-11 cursor-pointer rounded-full border-2 border-ink px-5 text-sm font-bold">Terminar sessão</button>
        </form>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[1.2fr_1fr]">
        <section className={card}>
          <h2 className={cardTitle}>Os meus dados</h2>
          {/* Só os campos do formulário: o que se passa a um componente "use client" vai para o
              browser, e o objeto user inteiro levava o hash da password */}
          <ProfileForm
            email={user.email}
            profile={{ name: user.name, nif: user.nif, address: user.address, postalCode: user.postalCode, city: user.city }}
          />
        </section>

        <div className="flex flex-col gap-6">
          <section className="flex flex-col gap-5 rounded-[32px] bg-ink p-6 text-white sm:p-8">
            <h2 className={cardTitle}>As minhas encomendas</h2>
            {orders.length === 0 ? (
              <div className="flex flex-col items-start gap-3">
                <p className="text-sm text-muted-claro">Ainda não tens encomendas.</p>
                <Link href="/catalogo" className="text-sm font-bold text-lima hover:underline">Ver perfumes →</Link>
              </div>
            ) : (
              <ul className="flex flex-col gap-2.5 text-sm">
                {orders.map((o) => (
                  <li key={o.id}>
                    <Link href={`/confirmacao/${o.id}`} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-ink-2 px-4 py-3 hover:bg-ink-3">
                      <span className="font-bold">#{o.id} · {o.createdAt.toLocaleDateString("pt-PT")}</span>
                      <Pill tone={STATUS_TONE[o.status] ?? "nevoa"} size="xs">{o.status}</Pill>
                      <span className="font-extrabold">{formatEur(o.total)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <details className={`${card} group`}>
            <summary className="cursor-pointer text-[15px] font-bold marker:text-violeta">Alterar palavra-passe</summary>
            <div className="mt-5"><PasswordForm /></div>
          </details>
        </div>
      </div>
    </div>
  );
}
