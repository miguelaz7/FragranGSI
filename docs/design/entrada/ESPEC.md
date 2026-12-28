# Cortina de entrada — especificação

> Desde 28/12 os textos não têm números nem coleções: no canto «PERFUMARIA ONLINE · GUIMARÃES» e, por baixo do título, «Há um perfume que só faz sentido na tua pele.»

Ecrã escuro de ecrã inteiro **antes** do hero da loja (seletor de mood "Hoje apetece-me algo…"). Substitui o hero escuro "Cheira a ti." que está hoje no topo da `/`.
Não tem botões nem links visíveis: o utilizador puxa a cortina para cima e a loja aparece por baixo.

Referência viva: `EntradaDesktop.dc.html` e `EntradaMobile.dc.html`. O `<script type="text/x-dc">` de cada ficheiro tem a lógica completa (física, gestos, estados). O HTML acima dele tem o layout. **Usa-os como referência de comportamento e números; não copies o formato `.dc.html`.**

## Layout
- **Desktop (1440×900)**
  - Fundo #0E0B14 com pregas verticais subtis (repeating-linear-gradient de 120 px).
  - Brilho violeta rgba(91,46,255,.55) e âmbar rgba(255,122,26,.38), ambos radial-gradient.
  - Foco de luz (cone branco a 15 %) por cima do frasco.
  - Logo "fragranGSI" no canto superior esquerdo; "COLEÇÃO OUTONO 2026 · 11 PERFUMES" no canto superior direito, em #B8B0C8.
  - h1 "Cheira / a *ti.*": Bricolage 800, 200 px, line-height .84; "ti." em Instrument Serif itálico lima.
  - Subtítulo "Onze perfumes novos. Um deles é teu." em #D5CEE3.
  - Frasco PERF001 (Âmbar Amadeirado) com 380 px de largura, centrado em (1010, 470).
- **Telemóvel (390×844)**
  - Logo centrado no topo; h1 de 100 px.
  - Frasco de 220 px centrado em (215, 560).
- **Faixa da loja à vista** por baixo da cortina: 48 px no desktop, 88 px no telemóvel. Mostra a marquee lima, para se perceber que há algo por baixo.
- **Pega**: aba lima #D4FF3F de 80×44, pendurada na bainha, com chevron ↑ e a palavra "PUXA" por cima (12 px, letter-spacing .22em).

## Efeito do rato: "montra"
- **Frasco vira-se para o cursor**: wrapper com `perspective(1100px) rotateY(yaw·24°) rotateX(−pitch·9°)`.
  - yaw = (x − centro do frasco) / (0,4·W); pitch = (y − centro) / (0,55·H), ambos limitados a ±1.
  - Mola k=40, c=10 (integração semi-implícita por frame).
- **Face lateral do vidro**: tira do lado oposto ao cursor, com largura 22·|yaw| em unidades do viewBox 160×220. Inclui o líquido escuro #A2722B. A tampa tem uma tira de 10·|yaw|.
- **Balanço**: rotate = −yawVel·3, máximo ±5°, mola k=140 c=9. O líquido tem mola k=50 c=3,5.
- **Luz**: segue o cursor com `1 − e^(−3·dt)`.
  - Brilho violeta centrado no cursor; o âmbar fica em espelho.
  - O cone de luz roda até ±18° para o lado do cursor.
  - O reflexo do vidro vai para o lado da luz; a sombra no chão vai ±16 para o lado oposto.
- **Parado** (2,5 s sem rato): yaw = 0,55·sin(0,45·t), e a luz acompanha.
- **Telemóvel**: deviceorientation, gamma → yaw e (beta−45) → pitch, com ±30° = 1. No iOS pede `DeviceOrientationEvent.requestPermission()` no 1.º toque. Sem permissão, roda sozinho.
- O título não se mexe e não fica nada desenhado no ecrã.

## Gesto da cortina
- **Pista**: aos 2,5 s sem interação, a cortina sobe a p=0,075 em 455 ms (ease-out cubic). Depois desce com e^(−5t)·cos(2,5πt) em 845 ms. Repete a cada 7,8 s, no máximo 3×, e para no 1.º gesto.
- **Arrasto** (Pointer Events + setPointerCapture, em qualquer ponto da cortina):
  - Começa depois de 6 px na vertical.
  - p = p0 + Δy/(0,7·H), manipulação direta.
  - A aba estica para 52 px e o cursor fica `grabbing`.
- **Roda / trackpad**: p += deltaY·0,0011 (telemóvel 0,0015). O gesto acaba após 160 ms sem eventos. Linhas (deltaMode 1) contam ×33. Listener `{passive:false}` só enquanto a cortina está fechada.
- **Soltar**:
  - Completa se p > 0,33 (com a roda, 0,12) ou se a velocidade para cima for > 0,6 px/ms. Duração clamp((1−p)·900, 280, 650) ms, ease-out quart, cubic-bezier(.25,1,.5,1).
  - Senão volta em 520 ms, ease-out back, cubic-bezier(.34,1.4,.64,1).
- **Bainha**: path SVG com o pico no x do dedo (suavizado 1−e^(−10dt)). Os cantos descem sag = 150·sin(πp); no telemóvel 90.
- **Percurso da cortina**: H − faixa + sag + 90.
- **Frasco durante a abertura**: vai da cortina para o círculo do hero da loja.
  - Desktop: centro (1050, 478), 230 px. Telemóvel: (195, 628), 140 px.
  - Usa ease-in-out cubic e sobe sin(πp)·90 (60 no telemóvel), como se estivesse preso ao tecido.
  - Ao aterrar faz squash scaleY −7 % e scaleX +5 % em 320 ms.
- **Loja**: entre p=0,25 e 1 sobe 50 px e escala de 0,965 para 1. Os chips entram em cascata de 7 %.

## Reduced motion
- Nada segue o rato nem o giroscópio; não há pista nem bainha curva.
- Mostra o texto "↑ Puxa para cima para abrir a loja" junto à aba.
- O arrasto continua direto. Ao soltar, completa ou volta em 200 ms linear.

## Acessibilidade
- **Um único h1** "Cheira a ti.", na cortina. Depois de abrir, a cortina fica no DOM fora do ecrã (translateY), e o hero da loja usa h2.
- **Link "Saltar para a loja"**: é o 1.º elemento focável e só aparece com foco. Abre a cortina e foca `#loja` (tabindex −1).
- **A pega é `<button aria-label="Abrir a loja (também podes puxar a cortina para cima)">`**: abre com Enter, Espaço, ↑, ↓ ou PageDown. Tem outline branco de 3 px. Depois de abrir passa a tabIndex −1 e aria-hidden.
- A loja fica `inert` enquanto a cortina está fechada.
- **Contrastes**: branco/#0E0B14 19,5 · #D5CEE3 12,8 · #B8B0C8 9,4 · lima 16,9 · tinta/lima 16 · branco/#5B2EFF 6,4.

## Implementação
- `components/EntryCurtain.tsx` ("use client") em `app/page.tsx`, por cima da loja. A loja renderiza logo, e os pedidos ao SAP não esperam pela cortina.
- Um único requestAnimationFrame. O estado fica em `useRef`; escreve só `transform`/`opacity` via `ref.style` e o `d` da bainha via `setAttribute`. **Nunca setState por frame.** Pausa o rAF com document.hidden ou com a cortina aberta.
- Usa o `components/Bottle.tsx` existente. Acrescenta props opcionais `side` (largura e lado da face lateral), `highlightX` e `shadowX`; o wrapper faz o perspective.
- Só aparece em "/" e 1× por sessão (`sessionStorage fg-curtain=1`). Não aparece em links diretos para outras páginas.
- Sem bibliotecas de animação. Usa `will-change: transform` só durante o gesto.
