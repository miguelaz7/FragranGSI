import type { SapInvoice } from "@/lib/integration/sap-invoices";
import { formatEur } from "@/lib/format";
import { VAT_RATE, netFromGross } from "@/lib/vat";
import { PrintButton } from "@/components/PrintButton";

// Fatura lida do SAP (nº, data, totais, IVA, documento contabilístico), com as linhas da
// encomenda da loja (nome e preço). Usada na conta do cliente e no backoffice; imprime-se
// (ou guarda-se em PDF) pelo browser.

type Customer = { name: string; address: string | null; postalCode: string | null; city: string | null; nif: string | null };
type Line = { sapProduct: string; name: string; quantity: number; unitPrice: number };

const fmtDate = (d: Date) => d.toLocaleDateString("pt-PT", { timeZone: "Europe/Lisbon" });

export function InvoiceView({ invoice, customer, lines, orderId }: { invoice: NonNullable<SapInvoice>; customer: Customer; lines: Line[]; orderId: number }) {
  return (
    <article className="mx-auto flex w-full max-w-[820px] flex-col gap-8 rounded-[28px] bg-white p-[clamp(24px,5vw,48px)] text-ink shadow-[0_10px_40px_rgba(22,18,29,.08)] print:max-w-none print:rounded-none print:shadow-none">
      <header className="flex flex-wrap items-start justify-between gap-6">
        <div>
          <p className="font-display text-3xl font-extrabold tracking-[-0.04em]">fragran<span className="text-violeta">GSI</span></p>
          <p className="mt-1 text-sm text-muted">Faturado por Global Bike Germany GmbH (empresa {invoice.companyCode}), no SAP S/4HANA</p>
        </div>
        <div className="text-right">
          <span className="inline-block rounded-full bg-lima px-3 py-1 text-xs font-extrabold">Fatura</span>
          <h1 className="mt-2 font-display text-[34px] font-extrabold tracking-[-0.03em]">{invoice.number}</h1>
          <p className="text-sm text-muted">Data: {fmtDate(invoice.date)}</p>
        </div>
      </header>

      <section className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-4">
        <div className="rounded-[18px] bg-nevoa p-4 text-[15px] leading-relaxed">
          <h2 className="mb-1 text-xs font-extrabold tracking-widest text-muted uppercase">Cliente</h2>
          <strong>{customer.name}</strong>
          <br />Parceiro SAP {invoice.customer}
          {customer.nif && <><br />NIF {customer.nif}</>}
          {customer.address && <><br />{customer.address}</>}
          {(customer.postalCode || customer.city) && <><br />{[customer.postalCode, customer.city].filter(Boolean).join(" ")}</>}
        </div>
        <div className="rounded-[18px] bg-nevoa p-4 text-[15px] leading-relaxed">
          <h2 className="mb-1 text-xs font-extrabold tracking-widest text-muted uppercase">Referências</h2>
          Encomenda da loja <strong>#{orderId}</strong> ({invoice.reference})
          <br />Encomenda de venda <strong>{invoice.items[0]?.salesOrder}</strong>
          <br />Entrega <strong>{invoice.items[0]?.delivery}</strong>
        </div>
        <div className="rounded-[18px] bg-nevoa p-4 text-[15px] leading-relaxed">
          <h2 className="mb-1 text-xs font-extrabold tracking-widest text-muted uppercase">Condições</h2>
          Pagamento: pronto, sem desconto ({invoice.paymentTerms})
          <br />Incoterms: {invoice.incoterms}
          <br />Moeda: {invoice.currency}
        </div>
      </section>

      <table className="w-full border-collapse text-[15px]">
        <thead className="text-left text-xs tracking-wider text-muted uppercase">
          <tr className="border-b-2 border-linha">
            <th className="py-2.5 pr-2 font-bold">Produto</th>
            <th className="py-2.5 pr-2 text-right font-bold">Qtd.</th>
            <th className="py-2.5 pr-2 text-right font-bold">Preço s/ IVA</th>
            <th className="py-2.5 text-right font-bold">Valor s/ IVA</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((l) => (
            <tr key={l.sapProduct} className="border-b border-linha">
              <td className="py-3.5 pr-2"><strong>{l.name}</strong><br /><span className="text-sm text-muted">{l.sapProduct}</span></td>
              <td className="py-3.5 pr-2 text-right tabular-nums">{l.quantity}</td>
              <td className="py-3.5 pr-2 text-right tabular-nums">{formatEur(netFromGross(l.unitPrice))}</td>
              <td className="py-3.5 text-right tabular-nums">{formatEur(netFromGross(l.unitPrice) * l.quantity)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="ml-auto flex w-full max-w-[320px] flex-col gap-1.5 text-[15px]">
        <div className="flex justify-between"><span>Valor líquido</span><span className="tabular-nums">{formatEur(invoice.net)}</span></div>
        <div className="flex justify-between"><span>IVA ({VAT_RATE * 100}%)</span><span className="tabular-nums">{formatEur(invoice.tax)}</span></div>
        <div className="mt-1.5 flex justify-between border-t-2 border-ink pt-3 font-display text-2xl font-extrabold"><span>Total</span><span className="tabular-nums">{formatEur(invoice.gross)}</span></div>
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-linha pt-4 text-sm text-muted">
        <span>
          {invoice.posted ? `Lançada na contabilidade (documento ${invoice.accountingDocument})` : "Ainda não lançada na contabilidade"}
          {" · "}Dados lidos do SAP S/4HANA
        </span>
        <PrintButton />
      </footer>
    </article>
  );
}
