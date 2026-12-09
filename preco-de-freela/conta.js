/**
 * conta.js: as contas do preço de freela, sem DOM (testadas em tests/preco-de-freela.test.mjs).
 *
 *   import { calcularPreco, orcarProjeto, cltEquivalente, converterMoeda, PADRAO } from './conta.js';
 *
 *   const r = calcularPreco({ ...PADRAO, liquido: 6000 });
 *   r.hora              // valor da hora, em real
 *   r.faturamentoMes    // quanto faturar por mês para sobrar o líquido
 *   r.regime            // { tipo: 'mei' | 'simples', anexo?: 'III' | 'V', ... }
 *
 * A conta vai do fim para o começo:
 *   1. o que a pessoa quer que sobre no bolso por mês
 *   2. + custos do trabalho (equipamento, internet, programas, outros) e contador (fora do MEI)
 *   3. + imposto do regime (MEI: DAS fixo; Simples: DAS do anexo III ou V, INSS e IR do pró-labore)
 *   4. = faturamento do mês; × 12 = faturamento do ano
 *   5. ÷ horas que dá para cobrar no ano (dias úteis − férias, feriados e dias doentes, menos a parte
 *      do tempo que não é faturável) = valor da hora.
 *
 * Os imports são relativos (e não /js/…) para o Node conseguir rodar os testes.
 */

import { MEI, SALARIO_MINIMO, SIMPLES, FGTS } from '../js/fiscal-2026.js';
import {
  dasMei,
  aliquotaEfetivaSimples,
  inssProLabore,
  inssEmpregado,
  irrfMensal,
} from '../js/impostos.js';
import { arredondar } from '../js/dinheiro.js';

/** Semanas num ano (365 ÷ 7 = 52,1; arredondado para baixo, como se costuma contar). */
export const SEMANAS_NO_ANO = 52;

/**
 * Padrões editáveis. Não são números fiscais: são pontos de partida, que a página explica e a
 * pessoa troca pelos dela.
 */
export const PADRAO = Object.freeze({
  liquido: null,
  horasDia: 8,
  diasSemana: 5,
  ferias: 20, // dias úteis: 4 semanas de folga (um mês inteiro, 30 dias corridos, dá de 21 a 22)
  feriados: 10, // feriados que caem em dia útil no ano, contando os da cidade
  doente: 5, // dias de doença e imprevistos
  naoFaturavel: 0.3, // 30% do tempo vai em prospecção, propostas, reuniões e administração
  equipamento: 170, // computador de uns R$ 6.000 que dura 3 anos
  internet: 150, // internet e celular
  programas: 100, // programas e assinaturas
  outros: 0, // coworking, cursos…
  contador: 300, // só fora do MEI
  regime: 'auto', // 'auto' | 'mei' | 'simples'
  horasProjeto: 40,
  margem: 0.2,
  rodadas: 2,
  moeda: 'BRL', // 'BRL' | 'USD' | 'EUR'
  cotacaoUSD: 5.4, // ponto de partida; a página pede para a pessoa atualizar
  cotacaoEUR: 6.3,
  perdaCambio: 0.02, // spread e tarifa da remessa
});

/** Horas do ano: quantas existem, quantas somem em folgas e quantas dá para cobrar. */
export function horasDoAno({ horasDia, diasSemana, ferias, feriados, doente, naoFaturavel }) {
  const diasUteis = SEMANAS_NO_ANO * diasSemana;
  const diasFolga = Math.min(diasUteis, ferias + feriados + doente);
  const diasTrabalhados = diasUteis - diasFolga;
  const total = diasUteis * horasDia;
  const folga = diasFolga * horasDia;
  const trabalhadas = diasTrabalhados * horasDia;
  const naoFaturaveis = trabalhadas * naoFaturavel;
  const faturaveis = trabalhadas - naoFaturaveis;
  return { diasUteis, diasFolga, diasTrabalhados, total, folga, trabalhadas, naoFaturaveis, faturaveis };
}

/** MEI: o imposto é o DAS fixo do mês (serviços). Sem contador. */
export function impostoMei() {
  return { tipo: 'mei', imposto: dasMei('servicos'), das: dasMei('servicos') };
}

/**
 * Simples Nacional para um faturamento mensal F (empresa ME de serviço, receita dos 12 meses = F × 12).
 * Anexo III: pró-labore de 28% do faturamento, para o fator R chegar a 28% (a folha inclui o pró-labore).
 * Anexo V: pró-labore de um salário mínimo, o menor costumeiro.
 * Em ambos, o INSS de 11% e o IR saem do pró-labore; a contribuição da empresa (CPP) já está no DAS.
 * @returns {null | {tipo:'simples', anexo, aliquota, das, proLabore, inss, irrf, imposto}}
 */
export function impostoSimples(faturamento, anexo) {
  const rbt12 = faturamento * 12;
  const s = aliquotaEfetivaSimples(rbt12, anexo);
  if (!s) return null;
  const minimo = anexo === 'III' ? Math.ceil(faturamento * SIMPLES.fatorRMinimo * 100) / 100 : 0;
  const proLabore = Math.max(SALARIO_MINIMO, minimo);
  const inss = inssProLabore(proLabore).valor;
  const irrf = irrfMensal({ rendimento: proLabore, inss }).imposto;
  const das = arredondar(faturamento * s.aliquotaEfetiva);
  return {
    tipo: 'simples',
    anexo,
    aliquota: s.aliquotaEfetiva,
    das,
    proLabore,
    inss,
    irrf,
    imposto: arredondar(das + inss + irrf),
  };
}

/**
 * Nome do que entra no imposto do mês, para o resumo. No Simples o total soma o DAS com o INSS
 * (e o IR, quando há) do pró-labore, e o nome diz isso.
 */
export function rotuloImposto(regime) {
  if (regime.tipo === 'mei') return 'MEI';
  const extra = regime.irrf > 0 ? 'INSS e IR do pró-labore' : 'INSS do pró-labore';
  return `Simples (anexo ${regime.anexo}) + ${extra}`;
}

/**
 * Acha o menor faturamento F (em centavos) em que F − gastos(F) ≥ alvo, por bisseção.
 * gastos(F) cresce mais devagar que F (nenhuma alíquota marginal chega a 100%), então a sobra cresce com F.
 */
function resolver(alvo, gastos) {
  const sobra = (f) => f - gastos(f);
  let baixo = 0;
  let alto = Math.max(1000, alvo * 2 + 1000);
  while (sobra(alto) < alvo) {
    alto *= 2;
    if (alto > 1e9) return null; // passa do teto do Simples: não há faturamento que resolva
  }
  for (let i = 0; i < 80; i++) {
    const meio = (baixo + alto) / 2;
    if (sobra(meio) >= alvo) alto = meio;
    else baixo = meio;
  }
  // Ajuste fino em centavos: o menor valor em centavos que ainda deixa o alvo.
  let f = Math.ceil(alto * 100) / 100;
  while (f > 0.01 && sobra(arredondar(f - 0.01)) >= alvo - 1e-9) f = arredondar(f - 0.01);
  return arredondar(f);
}

/**
 * A conta principal.
 * @param {object} e entradas (veja PADRAO). e.liquido é o que a pessoa quer que sobre por mês.
 */
export function calcularPreco(e) {
  const entrada = { ...PADRAO, ...e };
  const { liquido } = entrada;
  if (!(liquido > 0)) return null;

  const custos = arredondar(entrada.equipamento + entrada.internet + entrada.programas + entrada.outros);
  const horas = horasDoAno(entrada);
  if (!(horas.faturaveis > 0)) return { erro: 'sem-horas', horas };

  // MEI: faturamento = líquido + custos + DAS (sem contador).
  const mei = impostoMei();
  const fatMei = arredondar(liquido + custos + mei.imposto);
  const meiCabe = fatMei * 12 <= MEI.limiteAnual;

  // Simples: o anexo que pedir menos faturamento para o mesmo líquido.
  const opcoes = ['III', 'V']
    .map((anexo) => {
      const gastos = (f) => {
        const s = impostoSimples(f, anexo);
        return s ? s.imposto + custos + entrada.contador : Infinity;
      };
      const f = resolver(liquido, gastos);
      const s = f != null && impostoSimples(f, anexo);
      return s && { faturamento: f, regime: s };
    })
    .filter(Boolean)
    .sort((a, b) => a.faturamento - b.faturamento);
  const simples = opcoes[0] ?? null;

  if (!simples && !meiCabe && entrada.regime !== 'mei') return { erro: 'teto', horas };

  let escolha;
  if (entrada.regime === 'mei' || (entrada.regime === 'auto' && meiCabe) || !simples) {
    escolha = { faturamento: fatMei, regime: { ...mei, cabe: meiCabe }, contador: 0 };
  } else {
    escolha = { faturamento: simples.faturamento, regime: simples.regime, contador: entrada.contador };
  }

  const faturamentoMes = escolha.faturamento;
  const faturamentoAno = arredondar(faturamentoMes * 12);
  const hora = faturamentoAno / horas.faturaveis;
  const imposto = escolha.regime.imposto;

  return {
    liquido,
    custos,
    contador: escolha.contador,
    imposto,
    regime: escolha.regime,
    meiCabe,
    fatMei,
    faturamentoMes,
    faturamentoAno,
    horas,
    hora: arredondar(hora),
    horaExata: hora,
    dia: arredondar(hora * entrada.horasDia),
    // "salário ÷ 160": a conta ingênua de quem divide o que quer ganhar pelas horas de um mês
    // (horas por dia × dias por semana × 4 semanas; 160 h com 8 h e 5 dias).
    horasMesIngenuo: entrada.horasDia * entrada.diasSemana * 4,
    horaIngenua: arredondar(liquido / (entrada.horasDia * entrada.diasSemana * 4)),
    // Sobra conferida (deve ser ≥ liquido, por centavos):
    sobra: arredondar(faturamentoMes - imposto - custos - escolha.contador),
  };
}

/** Arredonda um preço para cima, de 10 em 10 reais, para ficar redondo na proposta. */
export function arredondarPreco(valor, passo = 10) {
  return Math.ceil(arredondar(valor) / passo - 1e-9) * passo;
}

/** Orçamento de projeto: horas × (1 + margem) × valor da hora, arredondado para cima. */
export function orcarProjeto({ hora, horasProjeto, margem }) {
  if (!(hora > 0) || !(horasProjeto > 0)) return null;
  const horasComMargem = horasProjeto * (1 + Math.max(0, margem || 0));
  const exato = horasComMargem * hora;
  return { horasComMargem, exato: arredondar(exato), preco: arredondarPreco(exato) };
}

/**
 * Valor na moeda estrangeira: o que o cliente paga para, depois da perda no câmbio e na remessa,
 * chegar o valor em real.  valorReal ÷ (cotação × (1 − perda)).
 */
export function converterMoeda(valorReal, { cotacao, perda = 0 }) {
  if (!(cotacao > 0)) return null;
  const recebido = cotacao * (1 - Math.min(0.9, Math.max(0, perda)));
  return valorReal / recebido;
}

/* ---- CLT equivalente ------------------------------------------------------------------------ */

/** Líquido de um pagamento CLT (salário, 13º ou mês de férias): bruto − INSS − IR. */
function liquidoClt(bruto) {
  const inss = inssEmpregado(bruto).valor;
  const ir = irrfMensal({ rendimento: bruto, inss }).imposto;
  return bruto - inss - ir;
}

/**
 * Quanto um salário CLT bruto deixa no ano: 11 meses de salário, 1 mês de férias com 1/3,
 * o 13º e o FGTS (8% sobre salários, 13º e 1/3). Sem dependentes e sem benefícios.
 * É uma estimativa: na folha real, férias e 13º têm cálculos de IR à parte.
 */
export function anoClt(salario) {
  const meses = 11 * liquidoClt(salario);
  const ferias = liquidoClt(salario * (4 / 3));
  const decimo = liquidoClt(salario);
  const fgts = FGTS * salario * (12 + 1 + 1 / 3);
  return arredondar(meses + ferias + decimo + fgts);
}

/** O que um salário CLT bruto deixa num mês comum, já sem INSS e IR (sem 13º, férias e FGTS). */
export function liquidoMesClt(salario) {
  return arredondar(liquidoClt(salario));
}

/**
 * O salário bruto de carteira que deixa no ano o mesmo que o freela quer sobrar (liquido × 12).
 * Arredondado para o real de cima.
 */
export function cltEquivalente(liquidoMes) {
  if (!(liquidoMes > 0)) return null;
  const alvo = liquidoMes * 12;
  let baixo = 0;
  let alto = liquidoMes * 2 + 1000;
  for (let i = 0; i < 80; i++) {
    const meio = (baixo + alto) / 2;
    if (anoClt(meio) >= alvo) alto = meio;
    else baixo = meio;
  }
  return Math.ceil(alto);
}

/**
 * Lê um número digitado pela pessoa, com vírgula ou ponto como decimal ("7,5", "7.5", " 12 ").
 * Devolve null se não houver número.
 */
export function lerNumero(texto) {
  const t = String(texto ?? '').trim().replace(/\s/g, '').replace(',', '.');
  if (t === '' || !/^\d*\.?\d+$|^\d+\.$/.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}
