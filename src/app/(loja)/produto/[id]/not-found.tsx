import { PAGE } from "@/lib/design";
import { ButtonLink } from "@/components/ui/Button";
import { Accent } from "@/components/ui/Title";
import { ArrowIcon } from "@/components/ui/icons";

// Mostrada quando o nº de material não existe no catálogo da loja
export default function ProdutoNaoEncontrado() {
  return (
    <div className={`${PAGE} pt-8`}>
      <div className="flex flex-col items-start gap-5 rounded-section bg-nevoa p-[clamp(28px,5vw,64px)]">
        <h1 className="title text-[clamp(40px,5vw,64px)]">Perfume não <Accent>encontrado</Accent></h1>
        <p className="text-[17px] text-muted">Este perfume não existe ou deixou de estar disponível na loja.</p>
        <ButtonLink href="/catalogo" variant="ink">Ver todos os perfumes<ArrowIcon /></ButtonLink>
      </div>
    </div>
  );
}
