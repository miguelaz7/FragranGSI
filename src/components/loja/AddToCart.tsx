"use client";

import Link from "next/link";
import { useActionState, useState, useSyncExternalStore } from "react";
import { addToCart, type AddToCartState } from "@/app/(loja)/carrinho/actions";
import { formatEur } from "@/lib/format";
import { BagIcon, HeartIcon } from "@/components/ui/icons";

const FAV_KEY = "fragrangsi:favoritos";
const FAV_EVENT = "fragrangsi:favoritos";

function readFavorites(): string[] {
  try {
    return JSON.parse(localStorage.getItem(FAV_KEY) ?? "[]");
  } catch {
    return []; // modo privado ou dados bloqueados: sem favoritos
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener(FAV_EVENT, onChange);
  window.addEventListener("storage", onChange); // alterações noutros separadores
  return () => {
    window.removeEventListener(FAV_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

// Favoritos só neste browser (localStorage). No servidor conta como "não favorito".
// TODO: guardar na conta do cliente quando houver a lista de favoritos na BD
function useFavorite(sapProduct: string) {
  const fav = useSyncExternalStore(subscribe, () => readFavorites().includes(sapProduct), () => false);
  const toggle = () => {
    const list = new Set(readFavorites());
    if (fav) list.delete(sapProduct);
    else list.add(sapProduct);
    try {
      localStorage.setItem(FAV_KEY, JSON.stringify([...list]));
    } catch {}
    window.dispatchEvent(new Event(FAV_EVENT));
  };
  return [fav, toggle] as const;
}

// Quantidade + "Adicionar" + favoritos da página de produto.
// A validação (preço, stock) é feita no servidor, na Server Action.
export function AddToCart({ sapProduct, maxQuantity, price }: { sapProduct: string; maxQuantity: number; price: number }) {
  const [quantity, setQuantity] = useState(1);
  const [state, formAction, pending] = useActionState<AddToCartState, FormData>(addToCart, null);
  const [fav, toggleFav] = useFavorite(sapProduct);
  const max = Math.min(maxQuantity, 99);

  return (
    <form action={formAction} className="flex flex-col gap-3">
      <input type="hidden" name="sapProduct" value={sapProduct} />
      <input type="hidden" name="quantity" value={quantity} />
      <div className="flex flex-wrap gap-2.5">
        <div className="flex h-15 items-center rounded-full bg-nevoa">
          <button
            type="button"
            aria-label="Diminuir quantidade"
            onClick={() => setQuantity((q) => Math.max(1, q - 1))}
            disabled={quantity <= 1}
            className="h-15 w-13 cursor-pointer text-[22px] disabled:cursor-default disabled:opacity-40"
          >
            −
          </button>
          <span aria-live="polite" className="min-w-7 text-center text-lg font-extrabold">{quantity}</span>
          <button
            type="button"
            aria-label="Aumentar quantidade"
            onClick={() => setQuantity((q) => Math.min(max, q + 1))}
            disabled={quantity >= max}
            className="h-15 w-13 cursor-pointer text-[22px] disabled:cursor-default disabled:opacity-40"
          >
            +
          </button>
        </div>
        <button
          type="submit"
          disabled={pending}
          className="btn-lift flex h-15 flex-[1_1_240px] cursor-pointer items-center justify-center gap-2.5 rounded-full bg-violeta text-[17px] font-bold text-white disabled:opacity-60"
        >
          <BagIcon />
          {pending ? "A adicionar…" : `Adicionar · ${formatEur(price * quantity)}`}
        </button>
        <button
          type="button"
          onClick={toggleFav}
          aria-pressed={fav}
          aria-label="Guardar nos favoritos"
          className={`btn-lift flex size-15 cursor-pointer items-center justify-center rounded-full border-2 border-ink ${fav ? "bg-floral" : ""}`}
        >
          <HeartIcon size={22} className={fav ? "fill-current" : ""} />
        </button>
      </div>
      {state && (
        <p role="status" className={`text-sm font-semibold ${state.ok ? "text-em-stock" : "text-erro"}`}>
          {state.message}{" "}
          {state.ok && <Link href="/carrinho" className="text-link underline">Ver carrinho</Link>}
        </p>
      )}
    </form>
  );
}
