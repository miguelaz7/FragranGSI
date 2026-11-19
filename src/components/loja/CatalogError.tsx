// Mensagem mostrada ao cliente quando o catálogo (Moloni / BD) não responde.
// O detalhe técnico fica no IntegrationLog (backoffice → Integração), não aqui.
export function CatalogError() {
  return (
    <div role="alert" className="flex flex-col gap-2 rounded-card bg-erro-bg p-7 text-ink">
      <p className="font-display text-2xl font-extrabold tracking-[-0.02em]">Não foi possível carregar os perfumes.</p>
      <p className="text-[15px] text-muted-2">O nosso sistema de stock está temporariamente indisponível. Tenta novamente dentro de alguns minutos.</p>
    </div>
  );
}
