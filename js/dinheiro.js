/**
 * dinheiro.js: formata e lê valores em real e porcentagens, no jeito brasileiro.
 *
 *   import { formatarReal, formatarPorcentagem, lerReal, arredondar } from '/js/dinheiro.js';
 *
 *   formatarReal(1234.5)                      // "R$ 1.234,50"
 *   formatarReal(1234.5, { centavos: false }) // "R$ 1.235"   (arredonda)
 *   formatarReal(1234.5, { simbolo: false })  // "1.234,50"
 *   formatarPorcentagem(0.1234)               // "12,3%"      (recebe fração: 0,1234 = 12,34%)
 *   formatarPorcentagem(0.1234, { casas: 2 }) // "12,34%"
 *   lerReal('R$ 1.234,56')                    // 1234.56
 *   lerReal('1234.56')                        // 1234.56  (ponto como decimal, colado de outro lugar)
 *   lerReal('')                               // null
 *   arredondar(10.005)                        // 10.01    (centavos, sem erro de ponto flutuante)
 *
 * Os espaços que o Intl põe depois de "R$" (espaço fino não separável) viram espaço comum, para o
 * texto ficar igual em todo navegador e nos testes.
 */

const cacheFormatos = new Map();

function formato(opcoes) {
  const chave = JSON.stringify(opcoes);
  let f = cacheFormatos.get(chave);
  if (!f) {
    f = new Intl.NumberFormat('pt-BR', opcoes);
    cacheFormatos.set(chave, f);
  }
  return f;
}

const limparEspacos = (texto) => texto.replace(/[\u00a0\u202f]/g, ' ');

/**
 * Arredonda para centavos (ou outras casas), com meio centavo para cima, corrigindo o erro de ponto
 * flutuante: 121,575 vira 121,58 (em binário, 121,575 × 100 dá 12157,4999…).
 */
export function arredondar(valor, casas = 2) {
  const fator = 10 ** casas;
  const escalado = Number((valor * fator).toPrecision(15));
  return (Math.sign(escalado) * Math.round(Math.abs(escalado))) / fator + 0;
}

/**
 * Formata um número como real.
 * @param {number} valor
 * @param {{centavos?: boolean, simbolo?: boolean}} [opcoes] centavos: true (padrão) mostra ,00;
 *   simbolo: true (padrão) põe "R$ " na frente.
 */
export function formatarReal(valor, { centavos = true, simbolo = true } = {}) {
  if (!Number.isFinite(valor)) return simbolo ? 'R$ –' : '–';
  const casas = centavos ? 2 : 0;
  const texto = formato(
    simbolo
      ? { style: 'currency', currency: 'BRL', minimumFractionDigits: casas, maximumFractionDigits: casas }
      : { minimumFractionDigits: casas, maximumFractionDigits: casas },
  ).format(arredondar(valor, casas));
  return limparEspacos(texto);
}

/**
 * Formata uma fração como porcentagem: 0.075 vira "7,5%".
 * @param {number} fracao
 * @param {{casas?: number, minimo?: number}} [opcoes] casas: máximo de casas decimais (padrão 1);
 *   minimo: mínimo de casas (padrão 0).
 */
export function formatarPorcentagem(fracao, { casas = 1, minimo = 0 } = {}) {
  if (!Number.isFinite(fracao)) return '–';
  const texto = formato({
    style: 'percent',
    minimumFractionDigits: Math.min(minimo, casas),
    maximumFractionDigits: casas,
  }).format(fracao);
  return limparEspacos(texto);
}

/**
 * Lê um valor em real escrito por uma pessoa e devolve o número, ou null se não houver número.
 * Aceita "R$ 1.234,56", "1234,56", "1.234", "1234.56" e "1,234.56".
 * Regra: o último separador (vírgula ou ponto) seguido de 1 ou 2 dígitos no fim é o decimal;
 * os outros são separadores de milhar. "1.234" (ponto e 3 dígitos) é mil duzentos e trinta e quatro.
 */
export function lerReal(texto) {
  if (texto == null) return null;
  let t = String(texto).replace(/[^\d.,-]/g, '');
  if (!/\d/.test(t)) return null;
  const negativo = t.startsWith('-');
  t = t.replace(/-/g, '');
  const m = t.match(/^(.*)[.,](\d{1,2})$/);
  let inteiro;
  let decimal = '';
  if (m && (t.includes(',') || /^\d*\.\d{1,2}$/.test(t) || /,.*\./.test(t))) {
    inteiro = m[1];
    decimal = m[2];
  } else {
    inteiro = t;
  }
  inteiro = inteiro.replace(/[.,]/g, '') || '0';
  const valor = Number(`${inteiro}.${decimal || '0'}`);
  if (!Number.isFinite(valor)) return null;
  return negativo ? -valor : valor;
}
