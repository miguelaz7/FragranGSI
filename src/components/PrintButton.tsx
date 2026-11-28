"use client";

// Imprime a página (no diálogo do browser dá para "Guardar como PDF"). Não aparece na impressão.
export function PrintButton({ label = "Imprimir / guardar PDF" }: { label?: string }) {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="btn-lift h-11 cursor-pointer rounded-full bg-ink px-5 text-sm font-bold text-white print:hidden"
    >
      {label}
    </button>
  );
}
