// Linha de comandos do robô dos descontos (K004 em Manage Prices - Sales):
//   node --env-file=.env scripts/rpa/desconto.mjs criar   PERF007-093 -5.21 [2026-12-13] [--ensaio] [--visivel]
//   node --env-file=.env scripts/rpa/desconto.mjs alterar PERF008-093 <registo> <atual> <novo> [2026-12-13|sem-fim] [--ensaio] [--visivel]
// Valores em EUR por unidade, sem IVA, negativos (0 = terminar a promoção). Sem data = sem fim.
// --ensaio: preenche tudo, não grava e apaga o rascunho.
import { alterarDesconto, criarDesconto } from "../../src/lib/rpa/desconto.mjs";

const args = process.argv.slice(2);
const [acao, codigo, ...resto] = args.filter((a) => !a.startsWith("--"));
const opcoes = { ensaio: args.includes("--ensaio"), visivel: args.includes("--visivel") };
const numero = (t) => Number(String(t ?? "").replace(",", "."));
const data = (t) => (t === undefined ? undefined : t === "sem-fim" ? null : t);

try {
  if (acao === "criar") await criarDesconto({ codigo, valor: numero(resto[0]), ate: data(resto[1]) ?? null, ...opcoes });
  else if (acao === "alterar") await alterarDesconto({ codigo, registo: resto[0], atual: numero(resto[1]), valor: numero(resto[2]), ate: data(resto[3]), ...opcoes });
  else {
    console.error("Uso: desconto.mjs criar|alterar PERFnnn-093 … [--ensaio] [--visivel] (ver o topo do ficheiro)");
    process.exitCode = 1;
  }
} catch (e) {
  console.error("\n✘ Parou:", e.message.split("\n")[0]);
  process.exitCode = 1;
}
