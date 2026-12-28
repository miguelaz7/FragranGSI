# fragranGSI

Loja online de perfumes ligada a um **SAP S/4HANA** a sério: compras na loja e a encomenda, a entrega e a fatura aparecem no SAP, feitas por um robô.

Projeto de IAIE, Universidade do Minho, 2026/27.

![Arquitetura](docs/arquitetura-tecnologica.png)

- **Loja** (`/`): catálogo, promoções, carrinho, checkout, conta com encomendas e faturas, e um assistente com IA que recomenda perfumes.
- **Backoffice** (`/admin`): produtos, preços, stock, clientes, encomendas, faturas, monitor de integração e analista com IA.
- **SAP**: o único ERP. A app **lê** por OData e **escreve** com um robô (Playwright) que faz no SAP Fiori os mesmos cliques que uma pessoa.

---

## Correr o projeto

### 1. O que precisas

| | |
|---|---|
| **Node.js 24** | `node -v` para confirmar |
| **Git** | para clonar o repositório |
| **Ficheiro `.env`** | com as credenciais; pede-o ao grupo |
| **Internet** | o SAP, a base de dados e a IA estão fora do teu PC |

Funciona em Linux, macOS e Windows. No Windows, o grupo usa o WSL.

### 2. Instalar

```bash
git clone https://github.com/miguelaz7/FragranGSI.git
cd FragranGSI
npm install
npx playwright install chromium
npx prisma generate
```

O Playwright instala o browser do robô. Em Linux ou WSL, se faltarem bibliotecas do sistema, usa `npx playwright install --with-deps chromium`.

### 3. Configurar o `.env`

Põe o `.env` do grupo na raiz do projeto. Se não o tiveres, copia o modelo e preenche-o:

```bash
cp .env.example .env
```

| Variável | Para quê | Sem ela |
|---|---|---|
| `DATABASE_URL` | PostgreSQL (Supabase) | a app não funciona |
| `SAP_BASE_URL`, `SAP_CLIENT`, `SAP_USER`, `SAP_PASSWORD` | leituras e robô no SAP | a loja fica sem catálogo |
| `SAP_PRODUCT_PREFIX`, `SAP_PLANT`, `SAP_SALES_ORG`, `SAP_DISTRIBUTION_CHANNEL` | que materiais do SAP são nossos | já vêm preenchidas no modelo |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | assistente e analista com IA | o assistente recomenda por regras; o analista não responde |

O `.env` está no `.gitignore`. **Nunca o ponhas no git.**

### 4. Arrancar

```bash
npm run dev
```

- Loja: <http://localhost:3000>
- Backoffice: <http://localhost:3000/admin>

---

## Antes de mexeres: isto é a sério

- **O SAP é partilhado e real.** Criar um perfume no backoffice cria um material que **não se pode apagar**. Uma compra na loja gera uma encomenda, uma entrega e uma fatura verdadeiras no sistema.
- **A base de dados é partilhada pelo grupo.** Nunca corras `prisma migrate reset` nem `prisma db seed`: o primeiro apaga os dados de todos e o segundo reescreve uma ficha já editada.
- **O backoffice não tem login.** Corre a app só no teu PC e não a exponhas na internet.
- **Não feches o servidor com um robô a meio.** O trabalho perde-se e tens de o repetir no monitor de integração.

---

## Experimentar em 5 minutos

1. Abre a loja e puxa a cortina para cima.
2. Em **Descobre o teu perfume**, responde às perguntas e vê o que a IA recomenda.
3. Cria uma conta. O robô cria o cliente no SAP em segundo plano, em cerca de um minuto.
4. Faz uma compra (o pagamento é simulado). A página de confirmação vai mostrando os passos no SAP; demora alguns minutos.
5. Em **Backoffice → Integração**, vê cada chamada feita ao SAP e à IA.

**Para ver o robô ao vivo:** em **Backoffice → Integração**, carrega em «Ver o robô a trabalhar» antes de fazeres uma compra. O browser do robô abre no PC onde corre o servidor.

---

## Como chega cada coisa ao SAP

| Ação | O que o robô faz |
|---|---|
| Novo perfume | Cria o material, o preço (PR00) e a entrada de stock |
| Mudar preço, promoção ou stock | Grava no Manage Prices - Sales (PR00 / K004) e no Manage Stock |
| Registo de cliente | Cria o parceiro de negócio |
| Compra na loja | Encomenda de venda → entrega com saída de stock → fatura |
| Sugestão do gestor com IA | A IA propõe, uma pessoa carrega em «Aplicar» e só então o robô grava |

Os robôs trabalham um de cada vez, numa fila. Se um passo falhar, fica no monitor com **«Tentar novamente»**, que continua do ponto onde parou.

O aspeto do frasco e o perfil do perfume (intensidade, projeção, etc.) não vêm do SAP: escolhem-se na ficha do produto, no backoffice, ou ficam automáticos.

---

## Deu problema?

| Sintoma | Solução |
|---|---|
| `Cannot find module '@/generated/prisma/client'` | `npx prisma generate` |
| `Unknown argument` ou erro do Prisma depois de um `git pull` | `npx prisma generate` e reinicia o servidor |
| `Falta DATABASE_URL no .env` | O `.env` não está na raiz do projeto ou está incompleto |
| Não liga à base de dados | Usa o endereço do *Session pooler* do Supabase (porta 5432); a ligação direta é só IPv6 |
| `Executable doesn't exist` no robô | `npx playwright install chromium` |
| `Another next dev server is already running` | Já há um servidor aberto neste projeto; usa esse ou fecha-o |
| «Não foi possível carregar os perfumes» | O SAP está em baixo ou as credenciais estão erradas; vê **Backoffice → Integração** |
| Mudei algo no Fiori e não aparece na loja | Espera um minuto ou usa «Sincronizar com o SAP» no backoffice |
| O robô falhou | Vê o erro em **Backoffice → Integração** e carrega em «Tentar novamente» |

---

## Para quem desenvolve

| Comando | O que faz |
|---|---|
| `npm run dev` | Servidor de desenvolvimento |
| `npm run build` e `npm start` | Versão de produção |
| `npm run lint` | Verifica o código |
| `npx prisma migrate deploy` | Aplica as migrações em falta na base de dados |

**Depois de cada `git pull`:** `npm install`, `npx prisma generate` e reiniciar o servidor.

**Testar o robô sem a app.** Com `--ensaio` faz tudo menos o último clique, por isso não grava nada no SAP. Com `--visivel` vês a janela.

```bash
node --env-file=.env scripts/rpa/criar-produto.mjs material PERF012-093 "Nome" --ensaio --visivel
node --env-file=.env scripts/rpa/desconto.mjs criar PERF007-093 -5.21 2026-12-31 --ensaio --visivel
```

### Onde está o quê

```text
src/app/(loja)/        páginas da loja
src/app/admin/         páginas do backoffice
src/app/api/           API Routes
src/components/        componentes da loja e do backoffice
src/lib/integration/   leituras do SAP, Gemini e registo das chamadas
src/lib/rpa/           robôs do SAP Fiori
src/lib/sales.ts       checkout e venda no SAP
prisma/                esquema da base de dados e migrações
postman/               coleção de pedidos para testar as APIs
docs/                  arquitetura e design
```

**Tecnologias:** Next.js 16, React 19, Tailwind CSS 4, Prisma 7, PostgreSQL, Playwright e Google Gemini.

O [`CLAUDE.md`](CLAUDE.md) tem o detalhe todo: decisões do grupo, serviços SAP testados e o funcionamento de cada fluxo.
