# fragranGSI

Loja online de perfumes integrada com o SAP S/4HANA (projeto de IAIE, Universidade do Minho, 2026/27).

- **Loja** (`/`): catálogo, ficha de produto, carrinho, conta de cliente e assistente de perfumes com IA (Gemini).
- **Backoffice** (`/admin`): dashboard, produtos, clientes, encomendas, monitor de integração e analista IA.
- **SAP**: os produtos, preços (PR00), stock e clientes vivem no SAP. A app **lê** por OData e **escreve** pela interface Fiori, com um robô (RPA com Playwright) que faz os mesmos cliques que faríamos à mão.

## Arrancar

Precisa de Node.js 24 e de um `.env` com as credenciais (ver `.env.example`; pedir ao grupo).

```bash
npm install
npx playwright install chromium   # browser do robô (RPA)
npx prisma generate
npm run dev                        # http://localhost:3000
```

A base de dados é partilhada pelo grupo (PostgreSQL no Supabase): não correr `prisma migrate reset` nem `prisma db seed`.

## Testar o robô sem a app

```bash
node --env-file=.env scripts/rpa/criar-produto.mjs material PERF012-093 "Nome" --ensaio --visivel
```

`--ensaio` faz tudo menos o último clique (não grava nada no SAP).

## Documentação

O `CLAUDE.md` descreve a arquitetura, as decisões e o que foi testado no sistema SAP (S20).
