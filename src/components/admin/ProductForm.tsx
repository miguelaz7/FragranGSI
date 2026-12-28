"use client";

import { useState } from "react";
import { saveProduct } from "@/app/admin/produtos/actions";
import { CONCENTRATIONS, FAMILIES, GENDERS } from "@/lib/product-options";
import { useKeptForm } from "@/lib/use-kept-form";
import type { BottleInfo } from "@/lib/bottle";
import { BottleEditor } from "@/components/admin/BottleEditor";
import type { ProfileInfo } from "@/lib/design";
import { ProfileEditor } from "@/components/admin/ProfileEditor";

type Info = BottleInfo & ProfileInfo & {
  gender: string;
  concentration: string;
  sizeMl: number;
  topNotes: string;
  heartNotes: string;
  baseNotes: string;
  description: string;
  featured: boolean;
  visible: boolean;
};

const input =
  "h-11 w-full rounded-xl border-2 border-linha bg-white px-3.5 text-sm focus:border-violeta focus:outline-none aria-[invalid=true]:border-erro";
const label = "flex flex-col gap-1.5 text-[13px] font-semibold";

// Formulário da ficha da loja (BD local). Em modo "novo" pede também o código SAP.
// Em modo "novo", `sapProduct` é o código sugerido (último + 1), que se pode alterar.
export function ProductForm({ mode, sapProduct, info }: { mode: "novo" | "editar"; sapProduct?: string; info?: Info | null }) {
  // useKeptForm: um erro (ou guardar) não apaga o que está escrito
  const { state, action, pending, formRef, onSubmit } = useKeptForm(saveProduct);
  // Só para mostrar o frasco e o perfil automáticos enquanto se preenche
  const [code, setCode] = useState(sapProduct ?? "");
  const [family, setFamily] = useState(info?.family ?? "");
  const [concentration, setConcentration] = useState(info?.concentration ?? "");
  const err = state?.errors ?? {};

  const field = (name: string) => ({
    name,
    "aria-invalid": err[name] ? true : undefined,
    "aria-describedby": err[name] ? `${name}-erro` : undefined,
  });
  const error = (name: string) =>
    err[name] && <span id={`${name}-erro`} className="text-xs font-normal text-erro">{err[name]}</span>;

  return (
    <form ref={formRef} action={action} onSubmit={onSubmit} className="flex flex-col gap-5">
      <input type="hidden" name="mode" value={mode} />

      {mode === "novo" ? (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-4">
          <label className={label}>
            Código do material no SAP
            <input {...field("sapProduct")} onChange={(e) => setCode(e.target.value.toUpperCase())} defaultValue={sapProduct} placeholder="PERF003-093" className={`${input} uppercase`} autoComplete="off" />
            <span className="text-xs font-normal text-muted">
              {sapProduct ? "Sugerido: o seguinte ao último código usado (podes alterá-lo). " : ""}
              O material é criado no SAP com este código e não se pode apagar depois.
            </span>
            {error("sapProduct")}
          </label>
          <label className={label}>
            Nome do perfume
            <input {...field("name")} maxLength={40} placeholder="Cedro Atlântico" className={input} autoComplete="off" />
            <span className="text-xs font-normal text-muted">Fica como descrição do material no SAP.</span>
            {error("name")}
          </label>
          <label className={label}>
            Preço de venda (com IVA, €)
            <input {...field("price")} inputMode="decimal" placeholder="ex.: 65,00" className={input} autoComplete="off" />
            <span className="text-xs font-normal text-muted">O SAP guarda-o sem IVA (PR00 = preço ÷ 1,19). Sem preço, o perfume não aparece na loja.</span>
            {error("price")}
          </label>
          <label className={label}>
            Stock inicial (unidades)
            <input {...field("stock")} type="number" min={0} max={10000} defaultValue={0} className={input} />
            <span className="text-xs font-normal text-muted">Entrada de stock no SAP (movimento 561).</span>
            {error("stock")}
          </label>
        </div>
      ) : (
        <input type="hidden" name="sapProduct" value={sapProduct} />
      )}

      <div className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-4">
        <label className={label}>
          Família olfativa
          <input {...field("family")} onChange={(e) => setFamily(e.target.value)} list="familias" defaultValue={info?.family} placeholder="ex.: Oriental amadeirado" className={input} />
          <datalist id="familias">
            {FAMILIES.map((f) => <option key={f} value={f} />)}
          </datalist>
          {error("family")}
        </label>
        <label className={label}>
          Género
          {/* key: depois de guardar, o React repõe o formulário e um select voltava ao valor
              com que abriu; ao mudar a key, é recriado com o valor guardado */}
          <select key={info?.gender} {...field("gender")} defaultValue={info?.gender ?? ""} className={input}>
            <option value="" disabled>Escolher…</option>
            {GENDERS.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}
          </select>
          {error("gender")}
        </label>
        <label className={label}>
          Concentração
          <select key={info?.concentration} {...field("concentration")} onChange={(e) => setConcentration(e.target.value)} defaultValue={info?.concentration ?? ""} className={input}>
            <option value="" disabled>Escolher…</option>
            {CONCENTRATIONS.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          {error("concentration")}
        </label>
        <label className={label}>
          Tamanho (ml)
          <input {...field("sizeMl")} type="number" min={1} max={1000} defaultValue={info?.sizeMl} className={input} />
          {error("sizeMl")}
        </label>
      </div>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-4">
        <label className={label}>
          Notas de topo
          <input {...field("topNotes")} defaultValue={info?.topNotes} placeholder="ex.: Bergamota, pimenta rosa" className={input} />
          {error("topNotes")}
        </label>
        <label className={label}>
          Notas de coração
          <input {...field("heartNotes")} defaultValue={info?.heartNotes} className={input} />
          {error("heartNotes")}
        </label>
        <label className={label}>
          Notas de fundo
          <input {...field("baseNotes")} defaultValue={info?.baseNotes} className={input} />
          {error("baseNotes")}
        </label>
      </div>

      <label className={label}>
        Descrição
        <textarea {...field("description")} defaultValue={info?.description} rows={3} className={`${input} h-auto py-2`} />
        {error("description")}
      </label>

      <BottleEditor code={code} family={family} info={info} error={err.bottle} />

      <ProfileEditor concentration={concentration} family={family} info={info} error={err.profile} />

      <div className="flex flex-wrap gap-6 text-sm">
        <label className="flex items-center gap-2">
          <input type="checkbox" name="featured" defaultChecked={info?.featured} className="size-5 accent-violeta" />
          Em destaque na página inicial
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" name="visible" defaultChecked={info?.visible ?? true} className="size-5 accent-violeta" />
          Visível na loja
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" disabled={pending} className="btn-lift h-11 cursor-pointer rounded-full bg-violeta px-6 text-sm font-bold text-white disabled:opacity-60">
          {pending ? (mode === "novo" ? "A guardar a ficha…" : "A guardar…") : mode === "novo" ? "Criar produto" : "Guardar ficha"}
        </button>
        {state && (
          <span role="status" className={`text-sm ${state.ok ? "text-em-stock" : "text-erro"}`}>{state.message}</span>
        )}
      </div>
    </form>
  );
}
