"use client";

import { useFormStatus } from "react-dom";
import { formatEur } from "@/lib/format";

// Botão "Pagar" do checkout: enquanto a encomenda é confirmada (stock no SAP, gravação),
// fica desativado e diz o que está a acontecer.
export function PayButton({ total, disabled }: { total: number; disabled: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={disabled || pending}
      className="btn-lift flex h-15.5 cursor-pointer items-center justify-center gap-2.5 rounded-full bg-lima text-lg font-extrabold text-ink disabled:cursor-not-allowed disabled:opacity-60"
    >
      {pending ? "A confirmar a encomenda…" : `Pagar ${formatEur(total)}`}
    </button>
  );
}
