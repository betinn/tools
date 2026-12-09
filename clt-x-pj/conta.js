/**
 * conta.js: a conta da calculadora CLT x PJ. Funções puras (sem DOM), testadas em
 * tests/clt-x-pj.test.mjs. Todos os números fiscais vêm de /js/fiscal-2026.js e as contas de imposto de
 * /js/impostos.js.
 *
 *   import { compararCltPj, contaClt, contaPj, valorPjPara } from './conta.js';
 *   compararCltPj({ clt: 6500, pj: 9000 })   // tudo o que a página mostra
 *
 * Como a conta é feita (um ano inteiro dos dois lados):
 *
 * CLT
 *   - 11 meses de salário normal: bruto − INSS − IRRF do mês (regra de 2026, com a redução).
 *   - 1 mês de férias: salário + 1/3, com INSS e IRRF sobre o total no mês (simplificação: a empresa
 *     costuma pagar as férias à parte, mas o valor do ano fica o mesmo para quem ganha um salário fixo).
 *   - 13º salário: INSS à parte e IRRF exclusivo na fonte (irrf13): a dedução que der menos imposto e a
 *     redução de 2026 medida no 13º bruto (Lei 9.250, art. 3º-A, §3º, incluído pela Lei 15.270/2025).
 *   - FGTS: 8% de tudo isso (salários, férias com 1/3 e 13º). Conta como dinheiro seu, porque é.
 *   - VR/VA: valor mensal × 11 (no mês de férias não vem). Plano de saúde: × 12. PLR: anual, com a
 *     tabela exclusiva da PLR.
 *
 * PJ
 *   - Faturamento do ano: valor mensal × (12 − dias de férias sem receber ÷ 30).
 *   - Simples Nacional: alíquota efetiva do anexo III ou V conforme o fator R (pró-labore × 12 ÷
 *     faturamento ≥ 28%). Pró-labore com INSS de 11% e IRRF do mês. O resto sai como lucro, sem IR.
 *   - MEI: DAS de serviços × 12 (o DAS já inclui o INSS). Só vale se o faturamento cabe no limite do ano;
 *     se não cabe, a conta usa o Simples com fator R e avisa.
 *   - Contador e custos do trabalho (equipamento, internet, programas): valor mensal × 12.
 *
 * Ponto de equilíbrio: no MEI, o bolso do PJ cai de degrau quando o faturamento passa do limite (a
 * conta vai para o Simples). Por isso a busca anda por trechos: o equilíbrio é o primeiro valor em que
 * o PJ alcança a CLT, e `volta` diz a faixa acima dele em que a CLT volta a ganhar, se houver.
 */

import { inssEmpregado, inssProLabore, irrfMensal, irrf13, simplesNacional, dasMei } from '../js/impostos.js';
import { FGTS, MEI, PLR, SALARIO_MINIMO, SIMPLES } from '../js/fiscal-2026.js';
import { arredondar } from '../js/dinheiro.js';

/*
 * Padrões de quem não mexe nos detalhes. Nenhum é número fiscal.
 * contador: R$ 300 por mês é uma estimativa de mercado para contabilidade online de PJ de serviço
 * no Simples; o MEI costuma dispensar contador, então lá o padrão é zero.
 */
export const PADROES = Object.freeze({
  vr: 0,
  saude: 0,
  plr: 0,
  dependentes: 0,
  regime: 'iii', // 'iii' (Simples com fator R), 'v' (Simples, anexo V) ou 'mei'
  proLabore: null, // null: automático
  contador: null, // null: automático (300 no Simples, 0 no MEI)
  custos: 0, // custos mensais do trabalho: equipamento, internet, programas
  ferias: 30, // dias de férias por ano em que o PJ não fatura
  margem: 0.1,
});
export const CONTADOR_SIMPLES = 300;
export const REGIMES = ['iii', 'v', 'mei'];

const num = (v, padrao = 0) => (Number.isFinite(v) && v >= 0 ? v : padrao);

/** IR exclusivo da PLR pela tabela anual própria. */
export function irPlr(valor) {
  const v = num(valor);
  const f = PLR.faixas.find((x) => v <= x.ate);
  return arredondar(Math.max(0, v * f.aliquota - f.deduzir));
}

/** O ano na CLT. */
export function contaClt({ salario, vr = 0, saude = 0, plr = 0, dependentes = 0 }) {
  const s = num(salario);
  const dep = Math.floor(num(dependentes));

  const inss = inssEmpregado(s).valor;
  const ir = irrfMensal({ rendimento: s, inss, dependentes: dep }).imposto;
  const liquidoMes = arredondar(s - inss - ir);

  const feriasBruto = arredondar((s * 4) / 3);
  const feriasInss = inssEmpregado(feriasBruto).valor;
  const feriasIr = irrfMensal({ rendimento: feriasBruto, inss: feriasInss, dependentes: dep }).imposto;
  const feriasLiquido = arredondar(feriasBruto - feriasInss - feriasIr);

  const decimoInss = inssEmpregado(s).valor;
  const decimoIr = irrf13({ valor: s, inss: decimoInss, dependentes: dep }).imposto;
  const decimoLiquido = arredondar(s - decimoInss - decimoIr);

  const plrBruto = num(plr);
  const plrIr = irPlr(plrBruto);

  const brutoSalarios = arredondar(11 * s + feriasBruto + s);
  const fgts = arredondar(FGTS * brutoSalarios);
  const beneficios = arredondar(num(vr) * 11 + num(saude) * 12);
  const inssAno = arredondar(11 * inss + feriasInss + decimoInss);
  const irAno = arredondar(11 * ir + feriasIr + decimoIr + plrIr);
  const bolso = arredondar(11 * liquidoMes + feriasLiquido + decimoLiquido + plrBruto - plrIr);
  const total = arredondar(bolso + fgts + beneficios);

  return {
    salario: s,
    mes: { bruto: s, inss, ir, liquido: liquidoMes },
    ferias: { bruto: feriasBruto, inss: feriasInss, ir: feriasIr, liquido: feriasLiquido },
    decimo: { bruto: s, inss: decimoInss, ir: decimoIr, liquido: decimoLiquido },
    plr: { bruto: plrBruto, ir: plrIr },
    brutoSalarios,
    fgts,
    beneficios,
    inss: inssAno,
    ir: irAno,
    bolso,
    total, // o que fica com a pessoa no ano: bolso + FGTS + benefícios
    partes: { bolso, ir: irAno, inss: inssAno, fgts, beneficios, custos: 0 },
  };
}

/** Pró-labore automático: no anexo III, o menor valor (em reais inteiros) que dá fator R de 28%. */
export function proLaboreAutomatico(faturamentoAno, regime) {
  if (regime === 'iii') return Math.max(SALARIO_MINIMO, Math.ceil((SIMPLES.fatorRMinimo * faturamentoAno) / 12));
  return SALARIO_MINIMO;
}

/** O ano no PJ. */
export function contaPj({ valor, ferias = PADROES.ferias, regime = PADROES.regime, proLabore = null, contador = null, custos = 0, dependentes = 0 }) {
  const v = num(valor);
  const dias = Math.min(180, num(ferias, PADROES.ferias));
  const meses = 12 - dias / 30;
  const faturamento = arredondar(v * meses);
  const avisos = [];
  let r = REGIMES.includes(regime) ? regime : 'iii';

  if (r === 'mei' && faturamento > MEI.limiteAnual) {
    avisos.push('mei-passou');
    r = 'iii';
  }

  if (r === 'mei') {
    const das = arredondar(dasMei('servicos') * 12);
    const inss = arredondar(MEI.das.inss * 12);
    const contadorAno = arredondar(num(contador, 0) * 12);
    const custosAno = arredondar(num(custos) * 12);
    avisos.push('mei-atividade');
    const imposto = arredondar(das - inss);
    const bolso = arredondar(faturamento - das - contadorAno - custosAno);
    return {
      valor: v, dias, meses, faturamento, regime: 'mei', regimePedido: regime, avisos,
      das, imposto, inss, ir: 0, contador: contadorAno, custos: custosAno, proLabore: null, bolso,
      // Nas barras o DAS vai inteiro numa camada só: ele é um boleto por mês com o INSS e o ISS dentro.
      partes: { bolso, ir: das, inss: 0, fgts: 0, beneficios: 0, custos: arredondar(contadorAno + custosAno) },
    };
  }

  const pl = proLabore != null && Number.isFinite(proLabore) && proLabore > 0 ? proLabore : proLaboreAutomatico(faturamento, r);
  if (pl < SALARIO_MINIMO) avisos.push('pro-labore-baixo');
  const s = simplesNacional({ rbt12: faturamento, folha12: pl * 12 });
  if (!s) {
    avisos.push('acima-do-simples');
    return null;
  }
  if (r === 'iii' && s.anexo === 'V') avisos.push('caiu-no-v');
  if (r === 'v' && s.anexo === 'III') avisos.push('ficou-no-iii');
  const das = arredondar(faturamento * s.aliquotaEfetiva);
  const inssMes = inssProLabore(pl).valor;
  const irMes = irrfMensal({ rendimento: pl, inss: inssMes, dependentes: Math.floor(num(dependentes)) }).imposto;
  const inss = arredondar(inssMes * 12);
  const irPl = arredondar(irMes * 12);
  const contadorAno = arredondar(num(contador, CONTADOR_SIMPLES) * 12);
  const custosAno = arredondar(num(custos) * 12);
  const bolso = arredondar(faturamento - das - inss - irPl - contadorAno - custosAno);
  return {
    valor: v, dias, meses, faturamento, regime: r, regimePedido: regime, avisos,
    anexo: s.anexo, fatorR: s.fatorR, aliquotaEfetiva: s.aliquotaEfetiva, faixa: s.faixa,
    das, imposto: arredondar(das + irPl), irProLabore: irPl, inss, ir: irPl, contador: contadorAno, custos: custosAno,
    proLabore: pl, proLaboreInss: inssMes, proLaboreIr: irMes, bolso,
    partes: { bolso, ir: arredondar(das + irPl), inss, fgts: 0, beneficios: 0, custos: arredondar(contadorAno + custosAno) },
  };
}

/**
 * Maior valor mensal (em reais inteiros) que ainda cabe no limite do MEI com esses dias parados, ou
 * null fora do MEI. Acima dele, a conta sai do MEI e o bolso cai de degrau.
 */
export function tetoMei(detalhes = {}) {
  if (detalhes.regime !== 'mei') return null;
  const dias = Math.min(180, num(detalhes.ferias, PADROES.ferias));
  return Math.floor(MEI.limiteAnual / (12 - dias / 30));
}

/** Menor inteiro em [de, ate] com bolso ≥ alvo, num trecho em que o bolso só cresce; null se não há. */
function primeiroNoTrecho(bolso, alvo, de, ate) {
  let alto = ate;
  if (!Number.isFinite(alto)) {
    alto = Math.max(de, 1000);
    while (bolso(alto) < alvo) {
      alto *= 2;
      if (alto > 1e7) return null;
    }
  } else if (bolso(alto) < alvo) {
    return null;
  }
  if (bolso(de) >= alvo) return de;
  let baixo = de;
  while (alto - baixo > 1) {
    const meio = Math.floor((baixo + alto) / 2);
    if (bolso(meio) >= alvo) alto = meio;
    else baixo = meio;
  }
  return alto;
}

const bolsoDe = (detalhes) => (v) => contaPj({ ...detalhes, valor: v })?.bolso ?? -Infinity;

/**
 * Menor valor mensal PJ (em reais inteiros) cujo "bolso" no ano chega a `alvo`, com os mesmos detalhes.
 * O bolso cresce com o valor dentro de cada trecho; no MEI há dois trechos (até o teto e acima dele).
 */
export function valorPjPara(alvo, detalhes = {}) {
  const bolso = bolsoDe(detalhes);
  const teto = tetoMei(detalhes);
  if (teto != null) {
    const noMei = primeiroNoTrecho(bolso, alvo, 0, teto);
    if (noMei != null) return noMei;
    return primeiroNoTrecho(bolso, alvo, teto + 1, Infinity);
  }
  return primeiroNoTrecho(bolso, alvo, 0, Infinity);
}

/**
 * No MEI, se o equilíbrio fica dentro do limite, a CLT pode voltar a ganhar logo acima dele, quando a
 * conta passa para o Simples. Devolve a faixa { de, ate } (reais inteiros, por mês) ou null.
 */
export function faixaCltVolta(alvo, detalhes, equilibrio) {
  const teto = tetoMei(detalhes);
  if (teto == null || equilibrio > teto) return null;
  const bolso = bolsoDe(detalhes);
  if (bolso(teto + 1) >= alvo) return null;
  const volta = primeiroNoTrecho(bolso, alvo, teto + 1, Infinity);
  return { de: teto + 1, ate: volta == null ? null : volta - 1 };
}

/** Arredonda para cima em múltiplos de 50, para o valor de pedir ficar redondo. */
export const arredondarPedido = (v) => Math.ceil(v / 50) * 50;

/**
 * Tudo o que a página mostra.
 * @param {object} e entradas: clt, pj e, opcionais, vr, saude, plr, dependentes, regime, proLabore,
 *   contador, ferias, margem (fração: 0,2 = 20%).
 */
export function compararCltPj(e) {
  const d = { ...PADROES, ...Object.fromEntries(Object.entries(e).filter(([, v]) => v != null)) };
  if (!(d.clt > 0) || !(d.pj > 0)) return null;
  const clt = contaClt({ salario: d.clt, vr: d.vr, saude: d.saude, plr: d.plr, dependentes: d.dependentes });
  const detalhesPj = { ferias: d.ferias, regime: d.regime, proLabore: e.proLabore ?? null, contador: e.contador ?? null, custos: d.custos, dependentes: d.dependentes };
  const pj = contaPj({ ...detalhesPj, valor: d.pj });
  if (!pj) return { clt, pj: null, erro: 'acima-do-simples' };
  const diferenca = arredondar(pj.bolso - clt.total);
  // Empate: diferença menor que 0,1% do ano da CLT (centavos e arredondamentos não decidem nada).
  const vencedor = Math.abs(diferenca) < Math.max(1, clt.total * 0.001) ? 'empate' : diferenca > 0 ? 'pj' : 'clt';
  const base = vencedor === 'pj' ? clt.total : pj.bolso;
  const porcentagem = base > 0 ? Math.abs(diferenca) / base : null;
  const equilibrio = valorPjPara(clt.total, detalhesPj);
  const volta = equilibrio == null ? null : faixaCltVolta(clt.total, detalhesPj, equilibrio);
  const margem = num(d.margem, PADROES.margem);
  const pedidoExato = valorPjPara(clt.total * (1 + margem), detalhesPj);
  const pedido = pedidoExato == null ? null : arredondarPedido(pedidoExato);
  const pedidoBolso = pedido == null ? null : contaPj({ ...detalhesPj, valor: pedido }).bolso;
  // Se a pessoa não escolheu MEI e a proposta cabe nele, a conta como MEI vai junto: muda a resposta
  // para quem pode ser MEI, mas fica de lado porque muitas profissões não podem.
  let comoMei = null;
  if (d.regime !== 'mei') {
    const m = contaPj({ ...detalhesPj, regime: 'mei', contador: null, valor: d.pj });
    if (m && m.regime === 'mei') {
      const dif = arredondar(m.bolso - clt.total);
      comoMei = { bolso: m.bolso, diferenca: dif, vencedor: Math.abs(dif) < Math.max(1, clt.total * 0.001) ? 'empate' : dif > 0 ? 'pj' : 'clt' };
    }
  }
  return { clt, pj, diferenca, vencedor, porcentagem, equilibrio, margem, pedido, pedidoBolso, volta, tetoMei: tetoMei(detalhesPj), comoMei, entradas: d };
}
