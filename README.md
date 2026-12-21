# fragranGSI

Loja online de perfumes integrada com o SAP S/4HANA (projeto de IAIE, Universidade do Minho, 2026/27).

![Arquitetura](docs/arquitetura-tecnologica.png)

- **Loja** (`/`): catálogo com promoções, ficha de produto, carrinho, checkout, conta de cliente com encomendas e faturas, e assistente de perfumes com IA (Gemini).
- **Backoffice** (`/admin`): dashboard, produtos (preço, promoção e stock), clientes, encomendas, faturas, monitor de integração e Analista IA.
- **SAP**: o único ERP. Produtos, preços (PR00), promoções (K004), stock, clientes, encomendas de venda, entregas e faturas vivem no SAP. A app **lê** por OData e **escreve** pela interface Fiori, com um robô (RPA com Playwright) que faz os mesmos cliques que faríamos à mão.

## Fluxos

| O quê | Como chega ao SAP |
|---|---|
| Novo perfume (backoffice) | O robô cria o material, o preço PR00 e a entrada de stock |
| Preço, promoção e stock (ficha do produto) | O robô grava no Manage Prices - Sales (PR00 / K004) e no Manage Stock |
| Registo de cliente | O robô cria o parceiro de negócio |
| Compra na loja | O robô faz a encomenda de venda → entrega com saída de stock → fatura; a fatura-recibo lê-se do SAP |
| Gestor de loja com IA (Analista IA) | O servidor calcula as vendas e o stock de cada perfume, o Gemini sugere promoções, entradas de stock e destaques, uma pessoa carrega em «Aplicar» e o robô grava no SAP |

Cada chamada ao SAP e à IA fica no monitor de integração, com «Tentar novamente» quando falha. O backoffice não tem login: a app corre só em localhost (num ambiente real ficaria reservado a utilizadores com o papel `admin`).

## Arrancar

Precisa de Node.js 24 e de um `.env` com as credenciais (ver `.env.example`; pedir ao grupo).

```bash
npm install
npx playwright install chromium   # browser do robô (RPA)
npx prisma migrate deploy         # aplica as migrações em falta na BD partilhada
npx prisma generate
npm run dev                        # http://localhost:3000
```

A base de dados é partilhada pelo grupo (PostgreSQL no Supabase): não correr `prisma migrate reset` nem `prisma db seed`.

Para ver o robô a trabalhar no Fiori durante uma demonstração: botão «Ver o robô a trabalhar» no monitor de integração (ou `RPA_VISIVEL=1 npm run dev`).

## Testar o robô sem a app

```bash
node --env-file=.env scripts/rpa/criar-produto.mjs material PERF012-093 "Nome" --ensaio --visivel
node --env-file=.env scripts/rpa/desconto.mjs criar PERF007-093 -5.21 2026-12-31 --ensaio --visivel
```

`--ensaio` faz tudo menos o último clique (não grava nada no SAP).

## Documentação

O `CLAUDE.md` descreve a arquitetura, as decisões e o que foi testado no sistema SAP (S20). A coleção do Postman (`postman/`) tem os pedidos da loja, do backoffice e as leituras OData do SAP.
