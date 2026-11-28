// IVA dos preços. O SAP guarda o preço de venda (condição PR00) SEM IVA e, ao faturar,
// soma o IVA da empresa que vende: Global Bike Germany (DE00), 19% (taxa normal alemã).
// A loja mostra os preços COM IVA; para o total da loja bater com a fatura do SAP, usa a
// mesma taxa. (Decisão de 28/11; antes o PR00 guardava o preço já com IVA.)

export const VAT_RATE = 0.19;

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Preço líquido do SAP (PR00) → preço de venda com IVA, mostrado na loja. */
export function grossFromNet(net: number) {
  return round2(net * (1 + VAT_RATE));
}

/**
 * Preço de venda com IVA (escrito no backoffice) → preço líquido a gravar no PR00.
 * Arredondado ao cêntimo, por isso o preço com IVA calculado de volta pode diferir 1 cêntimo.
 */
export function netFromGross(gross: number) {
  return round2(gross / (1 + VAT_RATE));
}

/** IVA contido num preço com IVA (para mostrar "IVA incluído"). */
export function vatIncluded(gross: number) {
  return round2(gross - gross / (1 + VAT_RATE));
}
