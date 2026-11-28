import type { Metadata } from "next";
import { connection } from "next/server";
import { getStoreCatalog } from "@/lib/catalog";
import { PAGE } from "@/lib/design";
import { AssistantForm } from "@/components/loja/AssistantForm";

export const metadata: Metadata = { title: "Descobre o teu perfume" };

// Família de cada perfume, só para pintar os frascos das sugestões.
// Se o catálogo falhar, o quiz funciona na mesma (frascos violeta).
async function loadFamilies() {
  await connection();
  const catalog = await getStoreCatalog().catch(() => []);
  return Object.fromEntries(catalog.map((p) => [p.sapProduct, p.info?.family ?? ""]));
}

export default function AssistentePage() {
  // A promessa não é esperada aqui: o quiz aparece logo e só os frascos aguardam
  return (
    <div className={`${PAGE} pt-8`}>
      <AssistantForm families={loadFamilies()} />
    </div>
  );
}
