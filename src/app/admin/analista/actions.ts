"use server";

import { after } from "next/server";
import { refresh, updateTag } from "next/cache";
import { db } from "@/lib/db";
import { analyzeStore, checkParams, KIND_LABEL, type PerfumeMetrics, type SuggestionKind } from "@/lib/advisor";
import { getSapPriceRecord } from "@/lib/integration/sap-prices";
import { sapToday } from "@/lib/integration/sap";
import { addStockViaRpa, changeDiscountViaRpa } from "@/lib/rpa-products";

// Ações dos cartões de decisão do Analista IA: analisar, aplicar e ignorar.
// Aplicar usa as mesmas funções que a ficha do produto (o robô grava no SAP em segundo
// plano, pela fila dos robôs); o estado do cartão passa a "a aplicar" e depois a
// "aplicada" ou "erro" quando o robô acaba.

export type AnalyzeState = { ok: boolean; message: string; summary?: string; discarded?: string[] } | null;

export async function analyze(): Promise<AnalyzeState> {
  try {
    const r = await analyzeStore();
    refresh();
    return {
      ok: true,
      summary: r.summary,
      discarded: r.discarded,
      message: r.saved ? `${r.saved} decisões sugeridas.` : "A IA não encontrou nada que justifique mudanças agora.",
    };
  } catch (err) {
    return { ok: false, message: `Não foi possível analisar: ${(err as Error).message}` };
  }
}

export type ApplyState = { ok: boolean; message: string } | null;

const setStatus = (id: string, status: string, message?: string) =>
  db.aiSuggestion.update({ where: { id }, data: { status, message: message ?? null, ...(status === "aplicada" && { appliedAt: new Date() }) } });

export async function applySuggestion(_prev: ApplyState, fd: FormData): Promise<ApplyState> {
  const id = String(fd.get("id") ?? "");
  const s = await db.aiSuggestion.findUnique({ where: { id } });
  if (!s || s.status !== "pendente") return { ok: false, message: "Esta sugestão já foi tratada." };
  const kind = s.kind as SuggestionKind;

  // A pessoa pode ter mudado a % / a data / a quantidade no cartão: validar outra vez
  const info = await db.productInfo.findUnique({ where: { sapProduct: s.sapProduct } });
  const m = s.metrics as unknown as PerfumeMetrics;
  const params: { pct?: number; until?: string; quantity?: number } = {};
  const error = checkParams(
    kind,
    { ...m, destaque: info?.featured ?? false },
    { pct: Number(fd.get("pct")), until: String(fd.get("until") ?? ""), quantity: Number(fd.get("quantity")) },
    sapToday().toISOString().slice(0, 10),
    params,
  );
  if (error) return { ok: false, message: `Não aplicado: ${error}.` };
  await db.aiSuggestion.update({ where: { id }, data: { params } });

  // Destaque: só na BD da loja, imediato
  if (kind === "destacar" || kind === "tirar_destaque") {
    if (!info) return { ok: false, message: "Este perfume não tem ficha na loja." };
    await db.productInfo.update({ where: { sapProduct: s.sapProduct }, data: { featured: kind === "destacar" } });
    await setStatus(id, "aplicada", kind === "destacar" ? "Em destaque na página inicial." : "Saiu da página inicial.");
    updateTag("catalogo");
    refresh();
    return { ok: true, message: "Feito." };
  }

  // Promoção / stock: o robô grava no SAP em segundo plano
  let run: () => Promise<unknown>;
  let done: string;
  if (kind === "promocao") {
    const pr00 = await getSapPriceRecord(s.sapProduct, `Desconto ${s.sapProduct}`).catch(() => null);
    if (!pr00) return { ok: false, message: "Não consegui ler o preço (PR00) no SAP. Tenta daqui a pouco." };
    const amount = -Math.round(pr00.valor * params.pct!) / 100; // a K004 é em EUR por unidade, sem IVA
    run = () => changeDiscountViaRpa({ sapProduct: s.sapProduct, amount, until: params.until! });
    done = `Promoção de ${params.pct}% gravada no SAP (K004 ${amount.toFixed(2).replace(".", ",")} €/un.) até ${params.until!.split("-").reverse().join("/")}.`;
  } else if (kind === "terminar_promocao") {
    run = () => changeDiscountViaRpa({ sapProduct: s.sapProduct, amount: 0, until: null });
    done = "Promoção terminada no SAP.";
  } else {
    run = () => addStockViaRpa(s.sapProduct, params.quantity!);
    done = `Entrada de ${params.quantity} un. lançada no SAP (Manage Stock).`;
  }

  await setStatus(id, "a aplicar", `O robô está a gravar no SAP: ${KIND_LABEL[kind].toLowerCase()}.`);
  after(async () => {
    try {
      await run();
      await setStatus(id, "aplicada", done);
    } catch (err) {
      await setStatus(id, "erro", `O robô falhou: ${(err as Error).message}. Vê o monitor de integração («Tentar novamente»).`);
    }
  });
  refresh();
  return { ok: true, message: "O robô está a gravar no SAP (cerca de 1 min)." };
}

export async function ignoreSuggestion(fd: FormData) {
  const id = String(fd.get("id") ?? "");
  await db.aiSuggestion.updateMany({ where: { id, status: "pendente" }, data: { status: "ignorada" } });
  refresh();
}
