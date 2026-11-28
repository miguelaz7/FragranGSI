"use client";

import { useState } from "react";

// Escolha do método de pagamento (do mockup). O pagamento é simulado no projeto: a escolha
// não fica guardada (a encomenda é confirmada sem cobrança) e a venda segue para o SAP.
const OPTIONS = [
  { key: "mbway", label: "MB WAY", hint: "Aprovas na app em segundos" },
  { key: "mb", label: "Referência Multibanco", hint: "No homebanking ou numa caixa" },
  { key: "card", label: "Cartão", hint: "Crédito ou débito" },
] as const;

const input = "h-13 rounded-2xl border-2 border-linha bg-white px-4 text-base font-normal";
const label = "flex flex-col gap-2 text-sm font-bold";

export function PaymentPicker() {
  const [pay, setPay] = useState<(typeof OPTIONS)[number]["key"]>("mbway");
  return (
    <>
      <div role="group" aria-label="Método de pagamento" className="grid grid-cols-[repeat(auto-fit,minmax(min(180px,100%),1fr))] gap-2.5">
        {OPTIONS.map((o) => {
          const on = pay === o.key;
          return (
            <button
              key={o.key}
              type="button"
              aria-pressed={on}
              onClick={() => setPay(o.key)}
              className={`btn-lift relative flex min-h-24 cursor-pointer flex-col justify-center gap-1 rounded-[20px] border-2 p-4 text-left ${on ? "border-violeta bg-[#F1ECFF]" : "border-[#E8E3F0] bg-white"}`}
            >
              <span className="text-base font-extrabold">{o.label}</span>
              <span className="text-[13px] text-muted">{o.hint}</span>
              {on && <span aria-hidden className="absolute top-2.5 right-2.5 flex size-6 items-center justify-center rounded-full bg-lima text-sm font-extrabold">✓</span>}
            </button>
          );
        })}
      </div>
      {pay === "mbway" && (
        <div className="flex flex-col gap-2.5">
          <label className={label}>Número MB WAY<input type="tel" name="mbway" placeholder="912 345 678" autoComplete="tel" className={input} /></label>
          <span className="text-[13px] text-muted">Vais receber um pedido na app MB WAY para aprovar o pagamento.</span>
        </div>
      )}
      {pay === "mb" && (
        <div className="rounded-[20px] bg-nevoa px-4.5 py-4 text-[15px] leading-normal">
          A referência Multibanco aparece no passo seguinte e segue também para o teu email. A encomenda é preparada assim que o pagamento for confirmado.
        </div>
      )}
      {pay === "card" && (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(160px,100%),1fr))] gap-3.5">
          <label className={`${label} col-span-full`}>Número do cartão<input type="text" inputMode="numeric" autoComplete="cc-number" placeholder="0000 0000 0000 0000" className={input} /></label>
          <label className={label}>Validade<input type="text" autoComplete="cc-exp" placeholder="MM/AA" className={input} /></label>
          <label className={label}>CVC<input type="text" inputMode="numeric" autoComplete="cc-csc" placeholder="123" className={input} /></label>
        </div>
      )}
      <span className="text-[13px] text-muted">Pagamento simulado no âmbito do projeto.</span>
    </>
  );
}
