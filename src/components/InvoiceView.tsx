import type { SapInvoice } from "@/lib/integration/sap-invoices";
import { formatEur } from "@/lib/format";
import { COMPANY, formatNif, invoiceDocNumber } from "@/lib/company";
import { VAT_RATE } from "@/lib/vat";
import { PrintButton } from "@/components/PrintButton";

// Fatura-recibo da loja, com o aspeto de uma fatura portuguesa: emitente com os dados legais
// (lib/company.ts), cliente, linhas, resumo do IVA, totais e pagamento. Os valores vêm do SAP
// (nº, data, linhas, totais, IVA, documento contabilístico). O desconto de cada linha (K004)
// = PR00 em vigor na data de preço × qtd − valor líquido da linha no SAP (`listPrices`).
// O IVA é o que o SAP aplicou (19%, ver lib/vat.ts). Sem ATCUD/QR code nem software
// certificado, por isso o rodapé diz que não tem validade fiscal.
// Imprime-se (ou guarda-se em PDF) pelo browser: os layouts escondem o resto da página.

type Customer = { name: string; address: string | null; postalCode: string | null; city: string | null; nif: string | null };

const fmtDate = (d: Date, tz = "UTC") => d.toLocaleDateString("pt-PT", { timeZone: tz }); // datas do SAP: dia, sem hora
const head = "text-[10.5px] font-extrabold tracking-[0.1em] text-muted uppercase";
const cell = "py-2.5 px-2 first:pl-0 last:pr-0";

export function InvoiceView({ invoice, customer, listPrices, orderId, paid }: {
  invoice: NonNullable<SapInvoice>;
  customer: Customer;
  listPrices: Map<string, number>; // PR00 sem IVA por material, na data de preço
  orderId: number;
  paid: { at: Date; amount: number }; // o que a loja cobrou no checkout
}) {
  const docNumber = invoiceDocNumber(invoice.number, invoice.date);
  const vat = `${Math.round(VAT_RATE * 100)}%`;
  const cents = (n: number) => Math.round(n * 100) / 100;

  // Linhas do SAP. Sem o PR00 (leitura falhou), o preço unitário é o líquido e não há desconto
  const lines = invoice.items.map((i) => {
    const list = listPrices.get(i.material);
    const gross = list != null ? cents(list * i.quantity) : i.net;
    const discount = cents(Math.max(0, gross - i.net));
    return { ...i, unit: list ?? (i.quantity ? i.net / i.quantity : i.net), gross, discount };
  });
  const totalGross = cents(lines.reduce((n, l) => n + l.gross, 0));
  const totalDiscount = cents(lines.reduce((n, l) => n + l.discount, 0));
  const hasDiscount = totalDiscount > 0;
  // A loja cobrou outro valor (ex.: o desconto mudou entre a compra e a venda no SAP)
  const paidDiff = cents(paid.amount - invoice.gross);

  return (
    <article className="invoice-print mx-auto flex w-full max-w-[860px] flex-col gap-8 rounded-[20px] bg-white px-[clamp(22px,5vw,52px)] py-[clamp(24px,5vw,48px)] text-[13.5px] leading-snug text-ink shadow-[0_10px_40px_rgba(22,18,29,.08)] print:max-w-none print:rounded-none print:p-0 print:shadow-none print:[print-color-adjust:exact]">
      {/* Emitente e tipo de documento */}
      <header className="flex flex-wrap items-start justify-between gap-6">
        <div className="flex flex-col gap-3">
          <p className="font-display text-[30px] leading-none font-extrabold tracking-[-0.04em]">
            fragran<span className="text-violeta">GSI</span>
          </p>
          <address className="text-[12.5px] leading-relaxed text-muted not-italic">
            <strong className="text-ink">{COMPANY.name}</strong>
            <br />{COMPANY.address}
            <br />{COMPANY.postalCode} {COMPANY.city}, {COMPANY.country}
            <br />NIPC {formatNif(COMPANY.nipc)}
            <br />{COMPANY.email} · {COMPANY.site}
          </address>
        </div>
        <div className="flex min-w-[240px] flex-col items-end gap-1 text-right">
          <span className="rounded-full bg-lima px-3 py-1 text-[11px] font-extrabold tracking-[0.08em] uppercase">Original</span>
          <h1 className="mt-2 font-display text-[26px] leading-tight font-extrabold tracking-[-0.02em]">Fatura-recibo</h1>
          <p className="font-display text-[22px] font-extrabold tracking-[-0.01em] tabular-nums">{docNumber}</p>
          <p className="text-xs text-muted">Doc. SAP {invoice.number}</p>
        </div>
      </header>

      {/* Dados do documento e cliente */}
      <section className="flex flex-wrap items-stretch justify-between gap-6">
        <dl className="grid flex-[1_1_260px] grid-cols-[auto_1fr] content-start gap-x-6 gap-y-1.5">
          <dt className="text-muted">Data de emissão</dt><dd className="font-semibold">{fmtDate(invoice.date)}</dd>
          <dt className="text-muted">Vencimento</dt><dd className="font-semibold">Pronto pagamento</dd>
          <dt className="text-muted">Encomenda online</dt><dd className="font-semibold">#{orderId}</dd>
          <dt className="text-muted">Encomenda de venda</dt><dd className="font-semibold">{invoice.items[0]?.salesOrder ?? "—"}</dd>
          <dt className="text-muted">Guia de remessa</dt><dd className="font-semibold">{invoice.items[0]?.delivery ?? "—"}</dd>
          <dt className="text-muted">Moeda</dt><dd className="font-semibold">{invoice.currency}</dd>
        </dl>
        <div className="flex-[1_1_280px] rounded-[16px] border-2 border-linha p-5">
          <p className={`${head} mb-2`}>Cliente</p>
          <p className="text-[15px] font-bold">{customer.name}</p>
          {customer.address && <p>{customer.address}</p>}
          {(customer.postalCode || customer.city) && <p>{[customer.postalCode, customer.city].filter(Boolean).join(" ")}</p>}
          <p className="mt-2">
            {customer.nif ? <>NIF {formatNif(customer.nif)}</> : <>Consumidor final</>}
            <span className="text-muted"> · Cliente nº {invoice.customer}</span>
          </p>
        </div>
      </section>

      {/* Linhas */}
      <table className="w-full border-collapse">
        <thead>
          <tr className="border-y-2 border-ink text-left">
            <th className={`${cell} ${head}`}>Código</th>
            <th className={`${cell} ${head}`}>Designação</th>
            <th className={`${cell} ${head} text-right`}>Qtd.</th>
            <th className={`${cell} ${head}`}>Un.</th>
            <th className={`${cell} ${head} text-right`}>Preço unit.</th>
            {hasDiscount && <th className={`${cell} ${head} text-right`}>Desconto</th>}
            <th className={`${cell} ${head} text-right`}>IVA</th>
            <th className={`${cell} ${head} text-right`}>Valor</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((l) => (
            <tr key={l.item} className="border-b border-linha break-inside-avoid">
              <td className={`${cell} font-mono text-xs`}>{l.material}</td>
              <td className={`${cell} font-semibold`}>{l.text}</td>
              <td className={`${cell} text-right tabular-nums`}>{l.quantity}</td>
              <td className={cell}>UN</td>
              <td className={`${cell} text-right tabular-nums`}>{formatEur(l.unit)}</td>
              {hasDiscount && <td className={`${cell} text-right tabular-nums`}>{l.discount > 0 ? `−${formatEur(l.discount)}` : "—"}</td>}
              <td className={`${cell} text-right tabular-nums`}>{vat}</td>
              <td className={`${cell} text-right font-semibold tabular-nums`}>{formatEur(l.net)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="-mt-6 text-xs text-muted">
        Preços sem IVA{hasDiscount && "; valor já com o desconto da promoção"}. Bens colocados à disposição do cliente na data de emissão.
      </p>

      {/* Resumo do IVA, pagamento e totais */}
      <section className="flex flex-wrap items-start justify-between gap-6 break-inside-avoid">
        <div className="flex flex-[1_1_300px] flex-col gap-5">
          <table className="w-full max-w-[360px] border-collapse">
            <caption className={`${head} pb-2 text-left`}>Quadro resumo do IVA</caption>
            <thead>
              <tr className="border-b-2 border-ink text-left">
                <th className={`${cell} ${head}`}>Taxa</th>
                <th className={`${cell} ${head} text-right`}>Incidência</th>
                <th className={`${cell} ${head} text-right`}>IVA</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-linha">
                <td className={cell}>Normal {vat}</td>
                <td className={`${cell} text-right tabular-nums`}>{formatEur(invoice.net)}</td>
                <td className={`${cell} text-right tabular-nums`}>{formatEur(invoice.tax)}</td>
              </tr>
            </tbody>
          </table>
          <div className="flex max-w-[360px] items-center gap-3 rounded-[14px] bg-entregue-bg px-4 py-3 text-entregue">
            <span className="font-display text-lg font-extrabold">Pago</span>
            <span className="text-[12.5px]">Loja online · {fmtDate(paid.at, "Europe/Lisbon")} · {formatEur(paid.amount)}</span>
          </div>
          {paidDiff !== 0 && (
            <p className="max-w-[360px] rounded-[14px] bg-pendente-bg px-4 py-3 text-[12.5px] text-pendente">
              O valor pago na loja ({formatEur(paid.amount)}) difere do faturado ({formatEur(invoice.gross)}) em{" "}
              <strong>{formatEur(Math.abs(paidDiff))}</strong>{paidDiff > 0 ? ", a devolver ao cliente" : ", em falta"}.
            </p>
          )}
        </div>
        <dl className="ml-auto grid w-full max-w-[320px] grid-cols-[1fr_auto] gap-x-6 gap-y-1.5">
          <dt className="text-muted">Total ilíquido</dt><dd className="text-right tabular-nums">{formatEur(totalGross)}</dd>
          <dt className="text-muted">Descontos</dt><dd className="text-right tabular-nums">{totalDiscount > 0 ? `−${formatEur(totalDiscount)}` : formatEur(0)}</dd>
          <dt className="text-muted">Total líquido</dt><dd className="text-right tabular-nums">{formatEur(invoice.net)}</dd>
          <dt className="text-muted">Total IVA</dt><dd className="text-right tabular-nums">{formatEur(invoice.tax)}</dd>
          <div className="col-span-2 mt-2 flex items-center justify-between gap-4 rounded-[14px] bg-ink px-4 py-3">
            <dt className="text-xs font-extrabold tracking-[0.08em] text-lima uppercase">Total ({invoice.currency})</dt>
            <dd className="font-display text-[26px] leading-none font-extrabold tracking-[-0.02em] text-white tabular-nums">{formatEur(invoice.gross)}</dd>
          </div>
        </dl>
      </section>

      {/* Rodapé legal */}
      <footer className="flex flex-col gap-2 border-t-2 border-linha pt-4 text-[11px] leading-relaxed text-muted">
        <p>
          {COMPANY.name} · Sede: {COMPANY.address}, {COMPANY.postalCode} {COMPANY.city} · Capital social{" "}
          {formatEur(COMPANY.shareCapital)} · Matriculada na {COMPANY.registry} sob o número único de matrícula e de pessoa
          coletiva {formatNif(COMPANY.nipc)}
        </p>
        <p className="font-semibold text-ink">Documento sem validade fiscal — projeto académico IAIE, Universidade do Minho.</p>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span>
            Emitido no SAP S/4HANA ({invoice.reference}) ·{" "}
            {invoice.posted ? `lançado na contabilidade, documento ${invoice.accountingDocument}` : "ainda não lançado na contabilidade"} · Página 1 de 1
          </span>
          <PrintButton />
        </div>
      </footer>
    </article>
  );
}
