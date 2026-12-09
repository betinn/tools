/**
 * conta.js: a conta do salário líquido. Funções puras (sem DOM), testadas em
 * tests/salario-liquido.test.mjs. Números fiscais de /js/fiscal-2026.js; INSS e IRRF de /js/impostos.js.
 *
 *   import { contaLiquido, brutoPara, comAumento, anoInteiro } from './conta.js';
 *   contaLiquido({ salario: 5000 })                  // tudo o que a página mostra do mês
 *   brutoPara(4000, { dependentes: 1 })              // bruto que deixa R$ 4.000 líquidos
 *   comAumento({ salario: 5000 }, { valor: 500 })    // quanto do aumento fica com a pessoa
 *   anoInteiro({ salario: 5000 })                    // 13º (duas parcelas) e férias + 1/3
 *
 * Como a conta é feita (um mês normal, salário fixo):
 *   1. INSS progressivo, faixa por faixa, até o teto (inssEmpregado).
 *   2. IRRF de 2026 (irrfMensal): a base é o bruto menos as deduções legais (INSS, R$ 189,59 por
 *      dependente e a pensão alimentícia judicial) ou menos o desconto simplificado de R$ 607,20, o que
 *      der menos imposto; depois, a redução da Lei 15.270/2025 pelo bruto do mês.
 *   3. Descontos que a pessoa escolhe: vale-transporte (até 6% do salário, ou o custo das passagens se
 *      for menor), plano de saúde, VR/VA, sindicato, outros, e a pensão, que também sai da folha.
 *   4. Líquido = bruto − INSS − IRRF − descontos.
 * Fora da conta: horas extras, adicionais, faltas, comissões e regras de convenção coletiva.
 */

import { inssEmpregado, irrfMensal, irrf13 } from '../js/impostos.js';
import { FGTS, VALE_TRANSPORTE_MAXIMO, ENCARGOS_EMPRESA } from '../js/fiscal-2026.js';
import { arredondar } from '../js/dinheiro.js';

const num = (v) => (Number.isFinite(v) && v > 0 ? v : 0);

/** Os descontos que a pessoa escolhe, normalizados. vt: true usa 6%; vtCusto limita ao custo das passagens. */
export function normalizarOpcoes({ dependentes = 0, pensao = 0, vt = false, vtCusto = null, saude = 0, vr = 0, sindicato = 0, outros = 0 } = {}) {
  return {
    dependentes: Math.min(20, Math.floor(num(dependentes))),
    pensao: num(pensao),
    vt: Boolean(vt),
    vtCusto: Number.isFinite(vtCusto) && vtCusto >= 0 ? vtCusto : null,
    saude: num(saude),
    vr: num(vr),
    sindicato: num(sindicato),
    outros: num(outros),
  };
}

/** Vale-transporte descontado: 6% do salário, ou o custo das passagens no mês, se for menor. */
export function descontoVt(salario, { vt, vtCusto }) {
  if (!vt) return 0;
  const seisPorCento = arredondar(num(salario) * VALE_TRANSPORTE_MAXIMO);
  return vtCusto == null ? seisPorCento : arredondar(Math.min(seisPorCento, vtCusto));
}

/**
 * Quanto o salário custa para a empresa por mês, em estimativa simples. Conta o salário, a reserva
 * de 13º (1/12) e de férias + 1/3 (1/12 × 4/3) e, sobre tudo isso, o FGTS de 8%.
 * - simples: empresa do Simples Nacional (a contribuição patronal vem na guia do Simples).
 * - outras: soma 20% de contribuição patronal e 2% de RAT (risco médio); sem as contribuições a
 *   terceiros, que variam pelo ramo. Por isso é "a partir de".
 */
export function custoEmpresa(salario) {
  const s = num(salario);
  const comReservas = s * (1 + 1 / 12 + 4 / 3 / 12);
  const e = ENCARGOS_EMPRESA;
  return {
    simples: arredondar(comReservas * (1 + FGTS)),
    outras: arredondar(comReservas * (1 + FGTS + e.patronal + e.ratMedio)),
  };
}

/** O mês: bruto, INSS faixa por faixa, IRRF de 2026, descontos e o líquido. */
export function contaLiquido({ salario, ...resto } = {}) {
  const bruto = num(salario);
  const o = normalizarOpcoes(resto);
  const inss = inssEmpregado(bruto);
  const ir = irrfMensal({ rendimento: bruto, inss: inss.valor, dependentes: o.dependentes, pensao: o.pensao });
  // Deduções legais, para mostrar a comparação com o desconto simplificado.
  const legal = irrfMensal({ rendimento: bruto, inss: inss.valor, dependentes: o.dependentes, pensao: o.pensao, deducao: 'legal' });
  const simplificado = irrfMensal({ rendimento: bruto, inss: inss.valor, dependentes: o.dependentes, pensao: o.pensao, deducao: 'simplificado' });
  const descontos = {
    pensao: o.pensao,
    vt: descontoVt(bruto, o),
    saude: o.saude,
    vr: o.vr,
    sindicato: o.sindicato,
    outros: o.outros,
  };
  const totalOpcionais = arredondar(Object.values(descontos).reduce((s, v) => s + v, 0));
  const impostos = arredondar(inss.valor + ir.imposto);
  const liquido = arredondar(bruto - impostos - totalOpcionais);
  return {
    bruto,
    opcoes: o,
    inss,
    ir,
    irLegal: legal,
    irSimplificado: simplificado,
    descontos,
    totalOpcionais,
    impostos,
    totalDescontos: arredondar(impostos + totalOpcionais),
    liquido,
    fgts: arredondar(bruto * FGTS),
    custoEmpresa: custoEmpresa(bruto),
    // Alíquota efetiva: INSS + IR sobre o bruto (os descontos opcionais não são imposto).
    aliquotaEfetiva: bruto > 0 ? impostos / bruto : 0,
  };
}

/**
 * O caminho inverso: o menor bruto (em centavos) cujo líquido chega a `alvo`, com os mesmos descontos.
 * Busca binária: o líquido só cresce quando o bruto cresce (a parte que vai para INSS e IR nunca passa
 * de 100% de um real a mais). Devolve null se o alvo não é positivo.
 */
export function brutoPara(alvo, opcoes = {}) {
  if (!(alvo > 0)) return null;
  const liquidoDe = (centavos) => contaLiquido({ ...opcoes, salario: centavos / 100 }).liquido;
  let baixo = 0;
  let alto = Math.ceil(alvo * 100);
  // Dobra até passar do alvo (descontos fixos podem pedir um bruto bem maior que o alvo).
  for (let i = 0; i < 40 && liquidoDe(alto) < alvo; i++) alto *= 2;
  if (liquidoDe(alto) < alvo) return null;
  while (baixo < alto) {
    const meio = Math.floor((baixo + alto) / 2);
    if (liquidoDe(meio) >= alvo) alto = meio;
    else baixo = meio + 1;
  }
  return alto / 100;
}

/**
 * Um aumento de `valor` reais ou `porcentagem` (fração: 0,1 = 10%) sobre o salário.
 * Devolve o mês de antes e de depois e quanto do aumento fica no bolso.
 */
export function comAumento(entradas, { valor = null, porcentagem = null } = {}) {
  const antes = contaLiquido(entradas);
  const aumento = valor != null ? num(valor) : arredondar(antes.bruto * num(porcentagem));
  if (!(aumento > 0) || !(antes.bruto > 0)) return null;
  const depois = contaLiquido({ ...entradas, salario: arredondar(antes.bruto + aumento) });
  const ganho = arredondar(depois.liquido - antes.liquido);
  return {
    antes,
    depois,
    aumento,
    ganho,
    fica: ganho / aumento, // fração do aumento que fica com a pessoa
    porcentagem: aumento / antes.bruto,
  };
}

/**
 * O ano: 13º em duas parcelas e férias de 30 dias com 1/3, para quem trabalhou o ano inteiro.
 * - 13º: a 1ª parcela (até 30 de novembro) é metade do salário, sem desconto. A 2ª (até 20 de
 *   dezembro) leva o resto menos o INSS e o IR do 13º inteiro. O IR do 13º é exclusivo na fonte,
 *   separado do salário (irrf13): a dedução que der menos imposto (legais ou simplificado) e a
 *   redução de 2026 medida no 13º bruto (Lei 9.250, art. 3º-A, §3º, incluído pela Lei 15.270/2025).
 *   Com isso, 13º de até R$ 5.000 não paga IR. Pensão e descontos opcionais ficam fora.
 * - Férias: salário + 1/3, com INSS e IR do mês sobre esse valor e a pensão, se houver. Os outros
 *   descontos opcionais seguem saindo como num mês normal.
 * - Ano no bolso: 11 meses normais + mês de férias + 13º.
 */
export function anoInteiro(entradas) {
  const mes = contaLiquido(entradas);
  const s = mes.bruto;
  const o = mes.opcoes;

  const inss13 = inssEmpregado(s).valor;
  const ir13 = irrf13({ valor: s, inss: inss13, dependentes: o.dependentes }).imposto;
  const primeira = arredondar(s / 2);
  const segunda = arredondar(s - primeira - inss13 - ir13);

  const feriasBruto = arredondar((s * 4) / 3);
  const feriasInss = inssEmpregado(feriasBruto).valor;
  const feriasIr = irrfMensal({ rendimento: feriasBruto, inss: feriasInss, dependentes: o.dependentes, pensao: o.pensao }).imposto;
  // No mês de férias não há ida ao trabalho: o vale-transporte não é descontado.
  const outrosDoMes = arredondar(mes.totalOpcionais - mes.descontos.vt);
  const feriasLiquido = arredondar(feriasBruto - feriasInss - feriasIr - outrosDoMes);

  const decimoLiquido = arredondar(primeira + segunda);
  const bolso = arredondar(11 * mes.liquido + feriasLiquido + decimoLiquido);
  const fgts = arredondar(FGTS * (11 * s + feriasBruto + s)); // 11 salários + férias com 1/3 + 13º
  return {
    mes,
    decimo: { bruto: s, inss: inss13, ir: ir13, primeira, segunda, liquido: decimoLiquido },
    ferias: { bruto: feriasBruto, inss: feriasInss, ir: feriasIr, descontos: outrosDoMes, liquido: feriasLiquido },
    bolso,
    fgts,
  };
}
