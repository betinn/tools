/**
 * impostos.js: as contas de imposto que as ferramentas dividem. Funções puras (sem DOM), testadas em
 * tests/impostos.test.js, com os números de js/fiscal-2026.js.
 *
 *   import { inssEmpregado, inssProLabore, irrfMensal, simplesNacional, aliquotaEfetivaSimples,
 *            limiteMei, situacaoMei, dasMei } from '/js/impostos.js';
 *
 *   inssEmpregado(5000)          // { valor: 501.51, aliquotaEfetiva: 0.1003, faixas: [...] }
 *   inssProLabore(5000)          // { valor: 550, base: 5000 }   (11%, base até o teto)
 *   irrfMensal({ rendimento: 6000, inss: 0 })  // imposto do mês com a regra de 2026
 *   simplesNacional({ rbt12: 300000, folha12: 90000 })  // anexo pelo fator R e alíquota efetiva
 *   aliquotaEfetivaSimples(300000, 'V')        // { aliquotaEfetiva, faixa, ... }
 *   dasMei('servicos')           // 86.05
 *   limiteMei({ mesAbertura: 7 }) // 40500 (abriu em julho: 6 meses × 6.750)
 *   situacaoMei({ faturamento: 90000 })  // { situacao: 'ate-20', ... }
 *
 * Os valores em real saem arredondados para centavos; as alíquotas saem como fração (0,1003 = 10,03%).
 */

import { INSS_EMPREGADO, TETO_INSS, INSS_PRO_LABORE, IRRF, SIMPLES, MEI } from './fiscal-2026.js';
import { arredondar } from './dinheiro.js';

/**
 * INSS descontado do salário de quem tem carteira assinada, faixa por faixa (progressivo).
 * Salário acima do teto paga o máximo (calculado sobre o teto).
 * @param {number} salario salário bruto do mês (salário de contribuição)
 * @returns {{valor: number, aliquotaEfetiva: number, base: number,
 *            faixas: Array<{de: number, ate: number, aliquota: number, valor: number}>}}
 */
export function inssEmpregado(salario) {
  const base = Math.max(0, Math.min(salario || 0, TETO_INSS));
  let anterior = 0;
  let total = 0;
  const faixas = [];
  for (const { ate, aliquota } of INSS_EMPREGADO) {
    if (base <= anterior) break;
    const parte = Math.min(base, ate) - anterior;
    const valor = parte * aliquota;
    faixas.push({ de: anterior, ate: Math.min(base, ate), aliquota, valor: arredondar(valor) });
    total += valor;
    anterior = ate;
  }
  const valor = arredondar(total);
  return { valor, base, aliquotaEfetiva: salario > 0 ? valor / salario : 0, faixas };
}

/** INSS do sócio sobre o pró-labore: 11% sobre o valor, limitado ao teto. */
export function inssProLabore(proLabore) {
  const base = Math.max(0, Math.min(proLabore || 0, TETO_INSS));
  return { valor: arredondar(base * INSS_PRO_LABORE), base };
}

/** Imposto pela tabela progressiva mensal, sobre uma base já deduzida. */
export function irrfPelaTabela(base) {
  const b = Math.max(0, base);
  const faixa = IRRF.faixas.find((f) => b <= f.ate);
  return {
    valor: arredondar(Math.max(0, b * faixa.aliquota - faixa.deduzir)),
    aliquota: faixa.aliquota,
    deduzir: faixa.deduzir,
  };
}

/** Redução da Lei 15.270/2025, pelo rendimento tributável bruto do mês, antes do limite do imposto. */
export function reducaoIrrf2026(rendimento) {
  const r = IRRF.reducao;
  if (rendimento <= r.isencaoAte) return r.maximaAteIsencao;
  // toFixed(10) tira o resto de ponto flutuante antes de arredondar: com R$ 7.000, 978,62 − 0,133145 × 7.000
  // dá 46,605 exatos, mas 46,60499999999998 em binário, e viraria R$ 46,60 em vez de R$ 46,61.
  if (rendimento <= r.fimDaReducao) return Math.max(0, arredondar(Number((r.constante - r.fator * rendimento).toFixed(10))));
  return 0;
}

/**
 * IRRF do mês com a regra de 2026 (tabela progressiva e redução da Lei 15.270/2025).
 *
 * @param {object} p
 * @param {number} p.rendimento rendimentos tributáveis do mês (o salário bruto, ou o pró-labore)
 * @param {number} [p.inss] INSS descontado no mês (dedução legal)
 * @param {number} [p.dependentes] número de dependentes
 * @param {number} [p.pensao] pensão alimentícia judicial paga no mês
 * @param {'auto'|'simplificado'|'legal'} [p.deducao] 'auto' (padrão) usa a que der menos imposto:
 *   as deduções legais (INSS + dependentes + pensão) ou o desconto simplificado de R$ 607,20.
 * @returns {{imposto: number, impostoTabela: number, reducao: number, base: number,
 *            deducao: number, usouSimplificado: boolean, aliquota: number, aliquotaEfetiva: number}}
 */
export function irrfMensal({ rendimento, inss = 0, dependentes = 0, pensao = 0, deducao = 'auto' }) {
  const legal = inss + dependentes * IRRF.dependente + pensao;
  const simplificado = IRRF.descontoSimplificado;
  const usouSimplificado = deducao === 'simplificado' || (deducao === 'auto' && simplificado > legal);
  const valorDeducao = arredondar(usouSimplificado ? simplificado : legal);
  const base = arredondar(Math.max(0, rendimento - valorDeducao));
  const tabela = irrfPelaTabela(base);
  const reducao = arredondar(Math.min(tabela.valor, reducaoIrrf2026(rendimento)));
  const imposto = arredondar(tabela.valor - reducao);
  return {
    imposto,
    impostoTabela: tabela.valor,
    reducao,
    base,
    deducao: valorDeducao,
    usouSimplificado,
    aliquota: tabela.aliquota,
    aliquotaEfetiva: rendimento > 0 ? imposto / rendimento : 0,
  };
}

/**
 * Alíquota efetiva do Simples Nacional num anexo: (RBT12 × nominal − parcela a deduzir) ÷ RBT12.
 * @param {number} rbt12 receita bruta dos últimos 12 meses. Empresa nova sem 12 meses: use a receita
 *   média dos meses que tem × 12 (LC 123, art. 18, §2º), ou o faturamento do mês × 12 no primeiro mês.
 * @param {'III'|'V'} anexo
 * @returns {{aliquotaEfetiva: number, aliquotaNominal: number, deduzir: number, faixa: number} | null}
 *   null se a receita passa do teto do Simples (R$ 4,8 milhões).
 */
export function aliquotaEfetivaSimples(rbt12, anexo) {
  const tabela = SIMPLES.anexos[anexo];
  if (!tabela) throw new Error(`Anexo desconhecido: ${anexo}`);
  if (rbt12 > SIMPLES.limiteAnual) return null;
  const indice = tabela.findIndex((f) => rbt12 <= f.ate);
  const f = tabela[indice];
  const aliquotaEfetiva = rbt12 > 0 ? (rbt12 * f.aliquota - f.deduzir) / rbt12 : f.aliquota;
  return { aliquotaEfetiva, aliquotaNominal: f.aliquota, deduzir: f.deduzir, faixa: indice + 1 };
}

/**
 * Simples para serviço que cai no Anexo V ou no III conforme o fator R (folha ÷ receita ≥ 28%).
 * Para atividade que é sempre do Anexo III, use aliquotaEfetivaSimples(rbt12, 'III').
 * @param {{rbt12: number, folha12: number}} p folha12: salários + pró-labore + CPP + FGTS dos 12 meses
 * @returns {{anexo: 'III'|'V', fatorR: number, aliquotaEfetiva: number, aliquotaNominal: number,
 *            deduzir: number, faixa: number} | null}
 */
export function simplesNacional({ rbt12, folha12 = 0 }) {
  const fatorR = rbt12 > 0 ? folha12 / rbt12 : 0;
  const anexo = fatorR >= SIMPLES.fatorRMinimo ? 'III' : 'V';
  const r = aliquotaEfetivaSimples(rbt12, anexo);
  return r && { anexo, fatorR, ...r };
}

/** DAS mensal do MEI por atividade: 'comercio' (comércio ou indústria), 'servicos' ou 'ambos'. */
export function dasMei(atividade) {
  const tabela = { comercio: MEI.das.comercioIndustria, servicos: MEI.das.servicos, ambos: MEI.das.comercioServicos };
  if (!(atividade in tabela)) throw new Error(`Atividade desconhecida: ${atividade}`);
  return tabela[atividade];
}

/**
 * Limite de faturamento do MEI no ano. Sem mesAbertura (ou aberto em ano anterior): R$ 81.000.
 * Aberto no ano: R$ 6.750 × meses do mês da abertura (contado inteiro) até dezembro.
 * @param {{mesAbertura?: number}} [p] mês de abertura no ano, de 1 (janeiro) a 12
 */
export function limiteMei({ mesAbertura } = {}) {
  if (!mesAbertura) return MEI.limiteAnual;
  const meses = 12 - mesAbertura + 1;
  return arredondar(MEI.limiteMensalProporcional * meses);
}

/**
 * Onde o faturamento do ano deixa o MEI.
 * @returns {{limite: number, comTolerancia: number, excesso: number,
 *            situacao: 'dentro'|'ate-20'|'acima-20'}}
 *   'dentro': continua MEI; 'ate-20': sai do MEI em 1º de janeiro do ano seguinte e paga a diferença
 *   sobre o excesso; 'acima-20': sai do MEI desde 1º de janeiro do ano (ou desde a abertura).
 */
export function situacaoMei({ faturamento, mesAbertura } = {}) {
  const limite = limiteMei({ mesAbertura });
  const comTolerancia = arredondar(limite * (1 + MEI.tolerancia));
  const excesso = arredondar(Math.max(0, faturamento - limite));
  let situacao = 'dentro';
  if (faturamento > comTolerancia) situacao = 'acima-20';
  else if (faturamento > limite) situacao = 'ate-20';
  return { limite, comTolerancia, excesso, situacao };
}

/**
 * IR do 13º salário em 2026 (acrescentado pela calculadora de rescisão, /rescisao).
 *
 * Regra, com as fontes (Planalto, consultado em 09/12/2026):
 * - O 13º é tributado à parte, só na fonte, sobre o valor inteiro, no mês da quitação (Lei 8.134/1990,
 *   art. 16, II e III), pela tabela progressiva mensal (Lei 7.713/1988, art. 26).
 *   https://www.planalto.gov.br/ccivil_03/leis/l8134.htm
 * - Deduções: as do art. 7º da Lei 8.134/1990 (art. 16, IV): INSS, dependentes, pensão e "as demais
 *   deduções admitidas na legislação em vigor" (art. 7º, III). Entre elas está o desconto simplificado
 *   mensal (Lei 9.250/1995, art. 4º, §2º, R$ 607,20), usado no lugar das outras quando dá menos imposto.
 *   A lei não proíbe o simplificado no 13º e os sistemas de folha o aplicam; é o que faz este cálculo.
 * - A redução de 2026 também vale para o 13º: "também será aplicada no cálculo do imposto cobrado
 *   exclusivamente na fonte no pagamento do décimo terceiro salário" (Lei 9.250/1995, art. 3º-A, §3º,
 *   incluído pela Lei 15.270/2025). O limite (R$ 5.000 e R$ 7.350) é medido no 13º bruto, o "valor
 *   integral" tributado. https://www.planalto.gov.br/ccivil_03/leis/l9250.htm
 * Resultado: 13º de até R$ 5.000 não paga IR; de R$ 5.000,01 a R$ 7.350, paga menos que pela tabela.
 *
 *   irrf13({ valor: 5000, inss: 501.51 })   // { imposto: 0, ... } (só com o INSS daria R$ 23,78)
 *
 * @param {{valor: number, inss?: number, dependentes?: number, pensao?: number}} p valor: o 13º bruto
 * @returns o mesmo objeto de irrfMensal ({ imposto, impostoTabela, reducao, base, usouSimplificado, … })
 */
export function irrf13({ valor, inss = 0, dependentes = 0, pensao = 0 }) {
  return irrfMensal({ rendimento: valor, inss, dependentes, pensao, deducao: 'auto' });
}
