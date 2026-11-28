// Linha de comandos do RPA (Fiori do S20, sem OData). Cada passo pode correr sozinho:
//   node --env-file=.env scripts/rpa/criar-produto.mjs material PERF006-093 "Limão do Algarve" [--ensaio] [--visivel]
//   node --env-file=.env scripts/rpa/criar-produto.mjs preco    PERF006-093 89               [--ensaio] [--visivel]
//   node --env-file=.env scripts/rpa/criar-produto.mjs stock    PERF006-093 50               [--ensaio] [--visivel]
//   node --env-file=.env scripts/rpa/criar-produto.mjs tudo     PERF006-093 "Limão do Algarve" 89 50 [--visivel]
// --ensaio: faz tudo menos o último clique (Create/Save/Post) e não deixa rascunhos.
// O backoffice usa as mesmas funções (src/lib/rpa-products.ts) para todas as escritas de produtos.
import { criarMaterial } from "../../src/lib/rpa/material.mjs";
import { criarPreco } from "../../src/lib/rpa/preco.mjs";
import { entradaStock } from "../../src/lib/rpa/stock.mjs";

const args = process.argv.slice(2);
const [passo, codigo, ...resto] = args.filter((a) => !a.startsWith("--"));
const opcoes = { ensaio: args.includes("--ensaio"), visivel: args.includes("--visivel") };
const numero = (t) => Number(String(t ?? "").replace(",", "."));

try {
  if (passo === "material") await criarMaterial({ codigo, nome: resto[0], ...opcoes });
  else if (passo === "preco") await criarPreco({ codigo, preco: numero(resto[0]), ...opcoes });
  else if (passo === "stock") await entradaStock({ codigo, qtd: numero(resto[0]), ...opcoes });
  else if (passo === "tudo") {
    const [nome, preco, qtd] = resto;
    await criarMaterial({ codigo, nome, ...opcoes });
    // O preço e o stock não dependem um do outro: correm em paralelo
    await Promise.all([
      criarPreco({ codigo, preco: numero(preco), ...opcoes }),
      entradaStock({ codigo, qtd: numero(qtd), ...opcoes }),
    ]);
  } else {
    console.error("Uso: criar-produto.mjs material|preco|stock|tudo PERFnnn-093 … [--ensaio] [--visivel] (ver o topo do ficheiro)");
    process.exitCode = 1;
  }
} catch (e) {
  console.error("\n✘ Parou:", e.message.split("\n")[0]);
  process.exitCode = 1;
}
