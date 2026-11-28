import "server-only";

// Fila dos robôs (RPA): um trabalho de cada vez, para não abrir vários browsers no Fiori
// ao mesmo tempo (o novo produto abre dois em paralelo para o preço e o stock, dentro
// do mesmo trabalho). Fica no globalThis para valer entre os módulos que o Next carrega
// em separado (Server Actions, API Routes).
const state = globalThis as unknown as { rpaQueue?: Promise<unknown> };

export function enqueueRpa<T>(job: () => Promise<T>): Promise<T> {
  const run = (state.rpaQueue ?? Promise.resolve()).then(job);
  state.rpaQueue = run.catch(() => {});
  return run;
}
