"use client";

import { useActionState } from "react";
import { addToCart, type AddToCartState } from "@/app/(loja)/carrinho/actions";
import { IconButton } from "@/components/ui/Button";
import { PlusIcon } from "@/components/ui/icons";

// Botão "+" do cartão de produto: adiciona 1 unidade com a mesma Server Action
// da página de produto (que valida preço e stock no servidor).
// variant "pill": botão com texto "Adicionar" (sugestões do assistente, fundo escuro)
export function QuickAdd({
  sapProduct,
  name,
  variant = "primary",
}: {
  sapProduct: string;
  name: string;
  variant?: "primary" | "ink" | "pill";
}) {
  const [state, formAction, pending] = useActionState<AddToCartState, FormData>(addToCart, null);
  return (
    <form action={formAction} className="relative">
      <input type="hidden" name="sapProduct" value={sapProduct} />
      <input type="hidden" name="quantity" value="1" />
      {variant === "pill" ? (
        <button
          type="submit"
          disabled={pending}
          aria-label={`Adicionar ${name} ao carrinho`}
          className="btn-lift inline-flex h-11 cursor-pointer items-center rounded-full bg-white px-4.5 text-sm font-bold text-ink disabled:opacity-60"
        >
          {state?.ok ? "Adicionado ✓" : "Adicionar"}
        </button>
      ) : (
        <IconButton type="submit" variant={variant} disabled={pending} aria-label={`Adicionar ${name} ao carrinho`}>
          {state?.ok ? <span aria-hidden className="text-lg font-extrabold">✓</span> : <PlusIcon />}
        </IconButton>
      )}
      <span role="status" className={state && !state.ok ? "absolute right-0 bottom-full mb-2 w-52 rounded-2xl bg-ink px-3 py-2 text-xs text-white" : "sr-only"}>
        {state?.message}
      </span>
    </form>
  );
}
