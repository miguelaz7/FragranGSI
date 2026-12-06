// Ordenação das tabelas do backoffice. A coluna e o sentido vão no URL (?ordem=nome&dir=desc),
// para a ordenação sobreviver a um refresh e aos formulários de cada linha.

export type SortDir = "asc" | "desc";
export type Sort<K extends string = string> = { key: K; dir: SortDir };

type Param = string | string[] | undefined;
const one = (v: Param) => (Array.isArray(v) ? v[0] : v);

/** Lê ?ordem e ?dir; se a coluna não for conhecida, usa a ordem por defeito. */
export function parseSort<K extends string>(ordem: Param, dir: Param, keys: readonly K[], fallback: Sort<K>): Sort<K> {
  const key = one(ordem);
  if (!key || !(keys as readonly string[]).includes(key)) return fallback;
  return { key: key as K, dir: one(dir) === "desc" ? "desc" : "asc" };
}

const collator = new Intl.Collator("pt", { numeric: true, sensitivity: "base" });

/** Ordena uma cópia das linhas. Os valores vazios (null/undefined) ficam sempre no fim. */
export function sortRows<T>(rows: T[], value: (row: T) => string | number | null | undefined, dir: SortDir): T[] {
  const sign = dir === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    const va = value(a);
    const vb = value(b);
    if (va == null || vb == null) return va == null ? (vb == null ? 0 : 1) : -1;
    const cmp = typeof va === "number" && typeof vb === "number" ? va - vb : collator.compare(String(va), String(vb));
    return cmp * sign;
  });
}
