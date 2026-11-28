# fragranGSI — novo visual ("pop")

Referência visual: os ficheiros em `docs/design/mockups/` (HTML com estilos inline; os {{...}}, <sc-for> e <sc-if> são do editor de mockups e mostram que dados/estado cada ecrã usa — não copiar esta sintaxe, reescrever em React + Tailwind).

## Cores (tokens)
- ink (texto, fundos escuros): #16121D
- branco: #FFFFFF · névoa (secções/inputs): #F4F1FA · linhas: #E2DCEC / #F0ECF6
- violeta (ação principal, botões "Adicionar", "Finalizar"): #5B2EFF · links: #4A22E0
- lima (destaques, badges, CTAs no hero/escuro): #D4FF3F (texto sempre ink por cima)
- texto secundário: #5E5670 (fundo branco) · #B8B0C8 / #D5CEE3 (fundo escuro)
- famílias olfativas (cor forte / fundo pastel dos cartões):
  amadeirado #2F6B4F / #E3EBD3 · floral #FF4F9A / #FFD6E7 · oriental #FF7A1A / #FFE0C7
  cítrico #FFC300 / #FFF3B0 · aquático #2BB3F0 / #D3F0FF · verde #3E9B5F / #D9F5E3 · gourmand #8C5BFF / #E9DDFF
- estados: em stock #1F9D55 · últimas unidades fundo lima · esgotado fundo ink
- backoffice: pendente #FFF3B0/#6B4E00 · enviada #D3F0FF/#0B4F6C · entregue #D9F5E3/#145A32 · erro #FFD6E7/#9B1047

## Tipografia (Google Fonts, next/font)
- Títulos: Bricolage Grotesque 800, letter-spacing negativo (-0.04em), line-height ~0.92
- Palavra de destaque nos títulos: Instrument Serif itálico (ex.: "Os mais *desejados*")
- Texto: DM Sans 400–700

## Forma e movimento
- Cantos muito arredondados: secções 40px, cartões 28px, botões/pills 999px; alvos ≥ 44px
- Cartão de produto: fundo pastel da família + frasco ilustrado (SVG) + caixa branca com família, nome, notas, preço e botão "+" violeta
- Hover: cartões sobem 6px com sombra; botões sobem 2px
- Animações: anel de texto a girar no hero, faixa lima a correr (marquee), frascos a flutuar; respeitar prefers-reduced-motion
- Linguagem: português de Portugal, tratar o cliente por "tu"

## Ecrãs
Loja: Main (hero com seletor de mood), Catalogo (filtros por família, só em stock, ordenar), Produto (tamanhos, quantidade, favoritos, pirâmide olfativa, perfil), Assistente (quiz com sugestões em tempo real), Carrinho, Checkout, Confirmacao, Conta.
Backoffice (/admin): AdminDashboard (resumo do dia por IA), AdminEncomendas, AdminIntegracao (explicar erro com IA, tentar novamente).
