import "server-only";
import { updateTag } from "next/cache";
import { getCatalog } from "@/lib/catalog";
import { updateSapPrice } from "@/lib/integration/sap-prices";

// Alterar um preço: grava o PR00 no SAP, que é de onde a loja lê.

type PriceChange = { sapProduct: string; price: number };

export async function changeProductPrice(sapProduct: string, price: number) {
  const product = (await getCatalog()).find((p) => p.sapProduct === sapProduct);
  if (!product) throw new Error("Este material não existe no SAP.");

  await updateSapPrice(sapProduct, price, `Preço ${sapProduct}`, { action: "preco-sap", payload: { sapProduct, price } });
  updateTag("catalogo"); // a loja passa a ver o preço novo no próximo pedido
}

// "Tentar novamente" no monitor de integração
export async function retryPrice(payload: unknown) {
  const { sapProduct, price } = payload as PriceChange;
  await changeProductPrice(sapProduct, price);
}
