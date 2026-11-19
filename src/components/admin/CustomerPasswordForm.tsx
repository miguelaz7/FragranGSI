"use client";

import { useActionState } from "react";
import { setCustomerPassword } from "@/app/admin/clientes/actions";

// Sem recuperação automática de password, é aqui que se dá ou repõe o acesso à loja.
export function CustomerPasswordForm({ id }: { id: string }) {
  const [message, action, pending] = useActionState<string | null, FormData>(setCustomerPassword, null);

  return (
    <form action={action} className="flex flex-wrap items-end gap-3">
      <input type="hidden" name="id" value={id} />
      <label className="flex flex-col gap-1.5 text-[13px] font-semibold">
        Nova palavra-passe
        <input
          name="password"
          type="password"
          autoComplete="new-password"
          className="h-11 w-60 rounded-xl border-2 border-linha bg-white px-3.5 text-sm font-normal focus:border-violeta focus:outline-none"
        />
      </label>
      <button type="submit" disabled={pending} className="btn-lift h-11 cursor-pointer rounded-full border-2 border-ink px-5 text-sm font-bold disabled:opacity-60">
        {pending ? "A guardar…" : "Definir"}
      </button>
      {message && <span role="status" className="basis-full text-sm">{message}</span>}
    </form>
  );
}
