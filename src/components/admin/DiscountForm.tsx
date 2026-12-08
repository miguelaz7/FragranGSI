"use client";

import { useActionState } from "react";
import { changeDiscount, type DiscountFormState } from "@/app/admin/produtos/actions";

// Promoção do perfume: desconto em % até uma data. O robô grava no SAP a condição K004
// (valor em EUR por unidade, calculado a partir do PR00), de onde a loja lê o preço riscado.
export function DiscountForm({ sapProduct, current, hasPrice }: {
  sapProduct: string;
  current: { pct: number; until: string | null } | null;
  hasPrice: boolean;
}) {
  const [state, action, pending] = useActionState<DiscountFormState, FormData>(changeDiscount, null);
  const input =
    "h-11 rounded-xl border-2 border-linha bg-white px-3.5 text-sm focus:border-violeta focus:outline-none aria-[invalid=true]:border-erro";

  return (
    <form action={action} className="flex flex-col gap-2 border-t border-linha-2 pt-4">
      <input type="hidden" name="sapProduct" value={sapProduct} />
      <p className="text-[13px] font-semibold">
        Promoção{" "}
        <span className="font-normal text-muted">
          {current
            ? `— agora com ${current.pct}% de desconto${current.until ? ` até ${current.until.split("-").reverse().join("/")}` : " (sem data de fim)"}`
            : "— sem desconto"}
        </span>
      </p>
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1.5 text-[13px] font-semibold">
          Desconto (%)
          <input
            name="pct"
            type="number"
            min={1}
            max={90}
            defaultValue={current?.pct ?? 10}
            disabled={!hasPrice}
            aria-invalid={state && !state.ok ? true : undefined}
            className={`${input} w-28`}
          />
        </label>
        <label className="flex flex-col gap-1.5 text-[13px] font-semibold">
          Até (inclusive)
          <input name="until" type="date" defaultValue={current?.until ?? ""} disabled={!hasPrice} className={`${input} w-44`} />
        </label>
        <button
          type="submit"
          disabled={pending || !hasPrice}
          className="btn-lift flex h-11 cursor-pointer items-center rounded-full bg-violeta px-5 text-sm font-bold text-white disabled:opacity-60"
        >
          {pending ? "A gravar no SAP…" : current ? "Alterar promoção" : "Pôr em promoção"}
        </button>
        {current && (
          <button
            type="submit"
            name="terminar"
            value="1"
            disabled={pending}
            className="btn-lift flex h-11 cursor-pointer items-center rounded-full border-2 border-ink px-5 text-sm font-bold disabled:opacity-60"
          >
            Terminar promoção
          </button>
        )}
      </div>
      <p className="text-xs text-muted">
        {hasPrice
          ? "Sem data, a promoção fica até a terminares. O SAP guarda o desconto em € (calculado a partir do preço atual): se mudares o preço, volta a aplicar a %."
          : "Cria primeiro o preço de venda."}
      </p>
      {state && <p role={state.ok ? "status" : "alert"} className={`text-sm ${state.ok ? "text-em-stock" : "text-erro"}`}>{state.message}</p>}
    </form>
  );
}
