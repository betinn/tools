/**
 * conta.js: as contas da calculadora de rescisão e 13º. Funções puras (sem DOM), testadas em
 * tests/rescisao.test.mjs. Números oficiais em /js/fiscal-2026.js; INSS e IR em /js/impostos.js.
 *
 *   import { calcularRescisao, calcularDecimo, compararSaidas, TIPOS } from './conta.js';
 *
 *   calcularRescisao({ tipo: 'sem-justa-causa', salario: 3000, admissao: '2023-03-01',
 *                      saida: '2026-12-09', aviso: 'indenizado' })
 *   // { liquido, verbas: [...], prazo, fgts: {...}, seguro: {...}, ... }
 *   calcularDecimo({ salario: 3000, admissao: '2020-01-01', ano: 2026 })
 *   // { bruto, primeira, segunda, inss, ir, liquido, avos }
 *
 * Datas entram como texto 'aaaa-mm-dd' e viram dias desde 1970 (UTC), para não ter fuso no meio.
 * A data de saída é o último dia de trabalho. Valores em real, arredondados para centavos.
 *
 * Como cada verba é tributada (Receita Federal e Lei 8.212/1991, art. 28, §9º):
 *   - saldo de salário: INSS e IR do mês (tabela mensal com a redução de 2026);
 *   - 13º: INSS e IR à parte (tributação exclusiva na fonte), também com a redução de 2026
 *     (Lei 9.250/1995, art. 3º-A, §3º, incluído pela Lei 15.270/2025);
 *   - aviso prévio indenizado, férias indenizadas + 1/3 e indenização do art. 479: sem INSS e sem IR
 *     (verbas indenizatórias; STJ, Súmula 386, para as férias).
 */

import { RESCISAO, SEGURO_DESEMPREGO, FGTS, SALARIO_MINIMO } from '../js/fiscal-2026.js';
import { inssEmpregado, irrfMensal } from '../js/impostos.js';
import { arredondar } from '../js/dinheiro.js';

/** Os tipos de saída, com o que cada um dá. */
export const TIPOS = Object.freeze({
  'sem-justa-causa': { nome: 'Demissão sem justa causa', curto: 'Ser mandado embora', aviso: true, decimo: true, feriasProp: true, multa: RESCISAO.multaFgts, saque: 1, seguro: true },
  pedido: { nome: 'Pedido de demissão', curto: 'Pedir demissão', aviso: false, decimo: true, feriasProp: true, multa: 0, saque: 0, seguro: false },
  acordo: { nome: 'Acordo (art. 484-A)', curto: 'Fazer acordo', aviso: true, metadeAviso: true, decimo: true, feriasProp: true, multa: RESCISAO.multaFgtsAcordo, saque: RESCISAO.saqueFgtsAcordo, seguro: false },
  'justa-causa': { nome: 'Justa causa', curto: 'Justa causa', aviso: false, decimo: false, feriasProp: false, multa: 0, saque: 0, seguro: false },
  'fim-contrato': { nome: 'Fim do contrato de experiência ou prazo', curto: 'Fim do contrato', aviso: false, decimo: true, feriasProp: true, multa: 0, saque: 1, seguro: false },
  'antecipada-empresa': { nome: 'Empresa encerrou o contrato de experiência antes', curto: 'Empresa encerrou antes', aviso: false, decimo: true, feriasProp: true, multa: RESCISAO.multaFgts, saque: 1, seguro: true, art479: true },
  'antecipada-empregado': { nome: 'Você encerrou o contrato de experiência antes', curto: 'Você encerrou antes', aviso: false, decimo: true, feriasProp: true, multa: 0, saque: 0, seguro: false, art480: true },
});

// ---- Datas ----------------------------------------------------------------------------------------
const DIA = 86400000;

/** 'aaaa-mm-dd' → dias desde 01/01/1970 (ou null se inválida). */
export function lerData(texto) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(texto ?? ''));
  if (!m) return null;
  const [a, mes, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const t = Date.UTC(a, mes - 1, d);
  const data = new Date(t);
  if (data.getUTCFullYear() !== a || data.getUTCMonth() !== mes - 1 || data.getUTCDate() !== d) return null;
  return t / DIA;
}
/** Dias desde 1970 → { a, m, d } (m de 1 a 12). */
export function partes(dias) {
  const data = new Date(dias * DIA);
  return { a: data.getUTCFullYear(), m: data.getUTCMonth() + 1, d: data.getUTCDate() };
}
const dataDe = (a, m, d) => Date.UTC(a, m - 1, d) / DIA;
const diasNoMes = (a, m) => new Date(Date.UTC(a, m, 0)).getUTCDate();
/** 'dd/mm/aaaa' */
export function formatarData(dias) {
  const { a, m, d } = partes(dias);
  return `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${a}`;
}
/** Soma meses mantendo o dia (31/01 + 1 mês = 28/02). */
export function somarMeses(dias, n) {
  const { a, m, d } = partes(dias);
  const total = a * 12 + (m - 1) + n;
  const na = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  return dataDe(na, nm, Math.min(d, diasNoMes(na, nm)));
}
/** Dia da semana: 0 domingo … 6 sábado. */
export const diaDaSemana = (dias) => new Date(dias * DIA).getUTCDay();

/** Anos completos de casa entre a admissão e o último dia (inclusive). */
export function anosCompletos(admissao, ultimo) {
  let anos = 0;
  while (somarMeses(admissao, 12 * (anos + 1)) <= ultimo + 1) anos++;
  return anos;
}

/**
 * Meses que contam para o 13º entre início e fim (inclusive), dentro de um ano civil: cada mês com
 * 15 dias ou mais de trabalho conta inteiro (Lei 4.090/1962, art. 1º, §2º).
 */
export function avos13(inicio, fim, ano) {
  let avos = 0;
  for (let m = 1; m <= 12; m++) {
    const de = Math.max(inicio, dataDe(ano, m, 1));
    const ate = Math.min(fim, dataDe(ano, m, diasNoMes(ano, m)));
    if (ate - de + 1 >= RESCISAO.minimoDiasMes13) avos++;
  }
  return avos;
}

/**
 * Avos de férias de um período aquisitivo que começou em `inicio` e parou em `fim` (inclusive):
 * meses cheios, mais um se a sobra passar de 14 dias (CLT, art. 146, parágrafo único). Máximo 12.
 */
export function avosFerias(inicio, fim) {
  let meses = 0;
  while (meses < 12 && somarMeses(inicio, meses + 1) <= fim + 1) meses++;
  if (meses >= 12) return 12;
  const sobra = fim + 1 - somarMeses(inicio, meses);
  return Math.min(12, meses + (sobra >= RESCISAO.minimoDiasMesFerias ? 1 : 0));
}

/** Dias de aviso prévio: 30 + 3 por ano completo, até 90 (Lei 12.506/2011). */
export function diasDeAviso(admissao, ultimo) {
  const extra = Math.min(RESCISAO.avisoMaximoDias - RESCISAO.avisoBaseDias, RESCISAO.avisoPorAno * anosCompletos(admissao, ultimo));
  return RESCISAO.avisoBaseDias + extra;
}

/** Dias de saldo de salário no mês da saída (mês comercial de 30 dias). */
export function diasDeSaldo(admissao, saida) {
  const s = partes(saida);
  const inicioMes = dataDe(s.a, s.m, 1);
  const de = Math.max(admissao, inicioMes);
  if (s.d === diasNoMes(s.a, s.m) && de === inicioMes) return RESCISAO.diasMesComercial;
  return Math.min(RESCISAO.diasMesComercial, saida - de + 1);
}

/** Meses que contam para o seguro-desemprego: mês com 15 dias ou mais de trabalho conta. */
export function mesesTrabalhados(admissao, ultimo) {
  let meses = 0;
  let inicio = admissao;
  while (somarMeses(inicio, 1) <= ultimo + 1) {
    meses++;
    inicio = somarMeses(admissao, meses);
  }
  if (ultimo + 1 - inicio >= 15) meses++;
  return meses;
}

// ---- Seguro-desemprego -------------------------------------------------------------------------------

/** Valor de cada parcela pela média dos últimos salários (tabela de 2026). */
export function parcelaSeguro(media) {
  const s = SEGURO_DESEMPREGO;
  let valor;
  if (media <= s.faixa1Ate) valor = media * s.faixa1Fator;
  else if (media <= s.faixa2Ate) valor = s.faixa2Base + s.faixa2Fator * (media - s.faixa1Ate);
  else valor = s.teto;
  return arredondar(Math.min(s.teto, Math.max(s.piso, valor)));
}

/**
 * Parcelas do seguro-desemprego.
 * @param {number} meses meses trabalhados com carteira (nos últimos 36)
 * @param {number} vez 1 (primeira vez que pede), 2 ou 3 (terceira em diante)
 * @returns {{parcelas: number, minimo: number}} parcelas 0 se não tem direito
 */
export function parcelasSeguro(meses, vez = 1) {
  const regra = SEGURO_DESEMPREGO.parcelas[Math.min(3, Math.max(1, vez))];
  let parcelas = 0;
  for (const f of regra.faixas) if (meses >= f.de) parcelas = f.parcelas;
  return { parcelas, minimo: regra.minimo };
}

// ---- 13º sozinho ---------------------------------------------------------------------------------------

/**
 * 13º do ano. 1ª parcela (até 30/11): metade, sem desconto. 2ª (até 20/12): o resto, com INSS e IR
 * sobre o 13º inteiro, à parte do salário. admissao antes do ano (ou vazia) = ano inteiro.
 */
export function calcularDecimo({ salario, variaveis = 0, admissao = null, ano = 2026, meses = null, dependentes = 0 }) {
  const remuneracao = (salario || 0) + (variaveis || 0);
  let avos = 12;
  if (meses != null) avos = Math.min(12, Math.max(0, Math.round(meses)));
  else {
    const adm = typeof admissao === 'number' ? admissao : lerData(admissao);
    if (adm != null && adm > dataDe(ano, 1, 1)) avos = avos13(adm, dataDe(ano, 12, 31), ano);
  }
  const bruto = arredondar((remuneracao * avos) / 12);
  const primeira = arredondar(bruto / 2);
  const inss = inssEmpregado(bruto).valor;
  const ir = irrfMensal({ rendimento: bruto, inss, dependentes, deducao: 'legal' });
  const segunda = arredondar(bruto - primeira - inss - ir.imposto);
  return {
    remuneracao, avos, bruto, primeira, segunda, inss, ir: ir.imposto, irDetalhe: ir,
    liquido: arredondar(primeira + segunda),
    datas: { primeira: dataDe(ano, RESCISAO.primeiraParcela13.mes, RESCISAO.primeiraParcela13.dia), segunda: dataDe(ano, RESCISAO.segundaParcela13.mes, RESCISAO.segundaParcela13.dia) },
  };
}

// ---- Rescisão ------------------------------------------------------------------------------------------

/**
 * Rescisão. p: { tipo (chave de TIPOS), salario, variaveis (média mensal), admissao, saida (último dia
 * de trabalho), fimPrevisto (contrato com prazo), aviso ('indenizado'|'trabalhado'|'nao-cumprido'|
 * 'dispensado'), vencidas (0 a 2), saldoFgts (null = estimar), saqueAniversario, dependentes,
 * vezSeguro (1, 2 ou 3+), recebeuPrimeira13 }. Devolve o resultado ou { erro }.
 */
export function calcularRescisao(p) {
  const tipo = TIPOS[p.tipo];
  if (!tipo) return { erro: 'tipo' };
  const salario = Number(p.salario) || 0;
  const variaveis = Number(p.variaveis) || 0;
  const remuneracao = salario + variaveis;
  const admissao = lerData(p.admissao);
  const saida = lerData(p.saida);
  if (!(salario > 0)) return { erro: 'salario' };
  if (admissao == null) return { erro: 'admissao' };
  if (saida == null) return { erro: 'saida' };
  if (saida < admissao) return { erro: 'ordem' };
  const dependentes = Math.max(0, Math.round(p.dependentes || 0));
  const porDia = remuneracao / RESCISAO.diasMesComercial;

  const verbas = [];
  const avisos = [];
  const somar = (v) => verbas.push({ ...v, valor: arredondar(v.valor) });

  // Aviso prévio
  const diasAviso = diasDeAviso(admissao, saida);
  let aviso = p.aviso;
  if (tipo.aviso) aviso = aviso === 'trabalhado' ? 'trabalhado' : 'indenizado';
  else if (p.tipo === 'pedido') aviso = ['nao-cumprido', 'dispensado'].includes(aviso) ? aviso : 'trabalhado';
  else aviso = null;
  let diasIndenizados = 0;
  if (aviso === 'indenizado') diasIndenizados = diasAviso;
  else if (aviso === 'trabalhado' && tipo.aviso) diasIndenizados = diasAviso - RESCISAO.avisoBaseDias; // os 3 dias por ano a mais
  const projecao = saida + diasIndenizados; // o aviso indenizado conta como tempo de casa (CLT, art. 487, §1º)

  // 1. Saldo de salário
  const diasSaldo = diasDeSaldo(admissao, saida);
  const saldo = porDia * diasSaldo;
  somar({ id: 'saldo', nome: 'Saldo de salário', explica: `${diasSaldo} ${diasSaldo === 1 ? 'dia trabalhado' : 'dias trabalhados'} no mês da saída.`, valor: saldo, tributo: 'mensal' });

  // 2. Aviso prévio indenizado
  let valorAviso = 0;
  if (diasIndenizados > 0) {
    valorAviso = porDia * diasIndenizados * (tipo.metadeAviso ? 0.5 : 1);
    let explica;
    if (aviso === 'indenizado') {
      explica = `${diasAviso} dias: 30 mais 3 por ano completo de casa.`;
      if (tipo.metadeAviso) explica = `Metade de ${diasAviso} dias de aviso, como manda o acordo.`;
    } else {
      explica = `Você trabalhou 30 dias de aviso; os ${diasIndenizados} dias a mais (3 por ano de casa) são pagos.`;
      if (tipo.metadeAviso) explica = `Metade dos ${diasIndenizados} dias a mais de aviso (3 por ano de casa), como manda o acordo.`;
    }
    somar({ id: 'aviso', nome: 'Aviso prévio indenizado', explica, valor: valorAviso, tributo: 'isento' });
  }

  // Indenização do art. 479 (empresa encerrou antes o contrato com prazo)
  const fimPrevisto = lerData(p.fimPrevisto);
  let valor479 = 0;
  if (tipo.art479 || tipo.art480) {
    if (fimPrevisto == null || fimPrevisto <= saida) return { erro: 'fim-previsto' };
    const restantes = fimPrevisto - saida;
    valor479 = (porDia * restantes) / 2;
    if (tipo.art479) {
      somar({ id: 'art479', nome: 'Indenização pelo fim antecipado', explica: `Metade do salário dos ${restantes} dias que faltavam até ${formatarData(fimPrevisto)} (CLT, art. 479).`, valor: valor479, tributo: 'isento' });
    } else {
      avisos.push({ id: 'art480', valor: arredondar(valor479) });
    }
  }

  // 3. 13º proporcional (do ano da saída até o fim da projeção do aviso)
  const { a: anoSaida } = partes(saida);
  const inicioAno = Math.max(admissao, dataDe(anoSaida, 1, 1));
  let avos = 0;
  let valor13 = 0;
  let adiantamento13 = 0;
  if (tipo.decimo) {
    const avosAno = avos13(inicioAno, projecao, anoSaida);
    const avosProximo = partes(projecao).a > anoSaida ? avos13(dataDe(anoSaida + 1, 1, 1), projecao, anoSaida + 1) : 0;
    avos = avosAno + avosProximo;
    valor13 = (remuneracao * avos) / 12;
    const avosAviso = avos - avos13(inicioAno, saida, anoSaida);
    const fracao = avosProximo > 0 ? `${avosAno}/12 de ${anoSaida} e ${avosProximo}/12 de ${anoSaida + 1}` : `${avos}/12`;
    const explica = `${fracao}: cada mês com 15 dias ou mais de trabalho${avosAviso > 0 ? `, ${avosAviso === 1 ? 'um deles' : `${avosAviso} deles`} pelo tempo do aviso` : ''}.`;
    if (avos > 0) somar({ id: 'decimo', nome: '13º salário proporcional', explica, valor: valor13, tributo: 'decimo' });
    if (p.recebeuPrimeira13) {
      const avosNov = avos13(inicioAno, Math.min(projecao, dataDe(anoSaida, 11, 30)), anoSaida);
      adiantamento13 = arredondar(Math.min(valor13, (remuneracao * avosNov) / 12 / 2));
    }
  }

  // 4. Férias vencidas (+1/3), em dobro se passaram do prazo de concessão (CLT, art. 137)
  const anos = anosCompletos(admissao, saida);
  const vencidas = Math.max(0, Math.min(Math.round(p.vencidas || 0), anos, 2));
  for (let k = 0; k < vencidas; k++) {
    const fimPeriodo = somarMeses(admissao, 12 * (anos - k)); // dia seguinte ao fim do período aquisitivo
    const dobro = saida >= somarMeses(fimPeriodo, 12);
    const valor = remuneracao * (4 / 3) * (dobro ? 2 : 1);
    const ate = formatarData(fimPeriodo - 1);
    somar({ id: `vencidas-${k}`, nome: dobro ? 'Férias vencidas + 1/3, em dobro' : 'Férias vencidas + 1/3', explica: dobro ? `Período completado em ${ate}: passou do prazo de 12 meses para tirar, então paga em dobro.` : `Período completado em ${ate}: um salário mais 1/3.`, valor, tributo: 'isento' });
  }

  // 5. Férias proporcionais (+1/3)
  let avosFeriasProp = 0;
  if (tipo.feriasProp) {
    const anosProj = anosCompletos(admissao, projecao);
    const inicioPeriodo = somarMeses(admissao, 12 * anosProj);
    avosFeriasProp = projecao >= inicioPeriodo ? avosFerias(inicioPeriodo, projecao) : 0;
    // A projeção do aviso pode fechar um período inteiro: ele entra aqui como 12/12.
    if (anosProj > anos) avosFeriasProp += 12 * (anosProj - anos);
    if (avosFeriasProp > 0) {
      const valor = ((remuneracao * avosFeriasProp) / 12) * (4 / 3);
      somar({ id: 'ferias', nome: 'Férias proporcionais + 1/3', explica: `${avosFeriasProp}/12 do período de férias que estava correndo, mais 1/3.`, valor, tributo: 'isento' });
    }
  }

  // Descontos
  const bruto = arredondar(verbas.reduce((s, v) => s + v.valor, 0));
  const saldoV = verbas.find((v) => v.id === 'saldo').valor;
  const inssSaldo = inssEmpregado(saldoV).valor;
  const irSaldo = irrfMensal({ rendimento: saldoV, inss: inssSaldo, dependentes }).imposto;
  const decimoV = verbas.find((v) => v.id === 'decimo')?.valor ?? 0;
  const inss13 = decimoV > 0 ? inssEmpregado(decimoV).valor : 0;
  const ir13 = decimoV > 0 ? irrfMensal({ rendimento: decimoV, inss: inss13, dependentes, deducao: 'legal' }).imposto : 0;
  const descontos = [];
  const descontar = (d) => d.valor > 0 && descontos.push({ ...d, valor: arredondar(d.valor) });
  descontar({ id: 'inss', nome: 'INSS sobre o salário', explica: 'Pela tabela de 2026, só sobre o saldo de salário.', valor: inssSaldo });
  descontar({ id: 'ir', nome: 'Imposto de renda sobre o salário', explica: 'Tabela do mês, com a redução de 2026.', valor: irSaldo });
  descontar({ id: 'inss13', nome: 'INSS sobre o 13º', explica: 'Calculado à parte, só sobre o 13º.', valor: inss13 });
  descontar({ id: 'ir13', nome: 'Imposto de renda sobre o 13º', explica: 'Calculado à parte do salário (tributação exclusiva), com a redução de 2026.', valor: ir13 });
  descontar({ id: 'adiantamento', nome: '1ª parcela do 13º, já paga', explica: 'Você já recebeu essa parte; ela sai do 13º.', valor: adiantamento13 });
  if (aviso === 'nao-cumprido') {
    descontar({ id: 'aviso-desconto', nome: 'Aviso prévio não cumprido', explica: 'Quem pede demissão e não cumpre os 30 dias pode ter um salário descontado (CLT, art. 487, §2º).', valor: remuneracao });
  }
  const totalDescontos = arredondar(descontos.reduce((s, d) => s + d.valor, 0));
  const liquidoBruto = arredondar(bruto - totalDescontos);
  const liquido = Math.max(0, liquidoBruto);
  if (liquidoBruto < 0) avisos.push({ id: 'negativo', valor: -liquidoBruto });

  // FGTS
  const depositoRescisao = arredondar(FGTS * (saldoV + valorAviso + decimoV));
  const informado = p.saldoFgts != null && p.saldoFgts !== '' && Number.isFinite(Number(p.saldoFgts));
  const saldoAntes = informado ? Number(p.saldoFgts) : estimarFgts(admissao, saida, remuneracao);
  const baseMulta = arredondar(saldoAntes + depositoRescisao);
  const multa = arredondar(baseMulta * tipo.multa);
  let saque = arredondar(baseMulta * tipo.saque + multa);
  let presoAniversario = false;
  if (p.saqueAniversario && tipo.saque > 0) {
    presoAniversario = true;
    saque = multa;
  }
  const fgts = { saldoAntes: arredondar(saldoAntes), estimado: !informado, depositoRescisao, baseMulta, multa, taxaMulta: tipo.multa, taxaSaque: tipo.saque, saque, fica: arredondar(baseMulta + multa - saque), presoAniversario };

  // Seguro-desemprego
  const vez = Math.min(3, Math.max(1, Math.round(p.vezSeguro || 1)));
  const meses = Math.min(36, mesesTrabalhados(admissao, projecao));
  const regra = parcelasSeguro(meses, vez);
  const parcela = parcelaSeguro(remuneracao);
  const seguro = {
    tipoDaDireito: tipo.seguro, meses, vez, minimo: regra.minimo,
    parcelas: tipo.seguro ? regra.parcelas : 0,
    parcela: tipo.seguro && regra.parcelas > 0 ? parcela : 0,
  };
  seguro.total = arredondar(seguro.parcelas * seguro.parcela);
  seguro.pedirDe = saida + SEGURO_DESEMPREGO.pedirDoDia;
  seguro.pedirAte = saida + SEGURO_DESEMPREGO.pedirAteDia;

  if (remuneracao < SALARIO_MINIMO) avisos.push({ id: 'abaixo-minimo' });

  return {
    tipo: p.tipo, tipoInfo: tipo, remuneracao, admissao, saida, projecao, aviso, diasAviso, diasIndenizados,
    anos, avos13: avos, avosFerias: avosFeriasProp, vencidas,
    verbas, descontos, bruto, totalDescontos, liquido,
    prazo: saida + RESCISAO.prazoPagamentoDias,
    fgts, seguro, avisos,
    tributos: { inssSaldo, irSaldo, inss13, ir13 },
  };
}

/**
 * Estimativa do saldo do FGTS antes da rescisão: 8% do salário de cada mês trabalhado antes do mês
 * da saída e dos 13º dos anos anteriores. Sem juros, sem correção e sem saques: é só uma ideia.
 */
export function estimarFgts(admissao, saida, remuneracao) {
  const a = partes(admissao);
  const s = partes(saida);
  const meses = Math.max(0, (s.a - a.a) * 12 + (s.m - a.m));
  let avos = 0;
  for (let ano = a.a; ano < s.a; ano++) avos += avos13(admissao, dataDe(ano, 12, 31), ano);
  return arredondar(FGTS * remuneracao * (meses + avos / 12));
}

/** "Dinheiro na mão": o que cai na conta, mais o FGTS que dá para sacar, mais o seguro estimado. */
export function totalNaMao(r) {
  return arredondar(r.liquido + r.fgts.saque + r.seguro.total);
}

/**
 * Compara tipos de saída com os mesmos dados ("e se eu pedir demissão em vez de esperar?").
 * Sem justa causa e acordo com aviso indenizado; pedido de demissão cumprindo o aviso.
 */
export function compararSaidas(p, tipos = ['pedido', 'acordo', 'sem-justa-causa']) {
  return tipos.map((tipo) => {
    const aviso = tipo === 'pedido' ? 'trabalhado' : 'indenizado';
    const r = calcularRescisao({ ...p, tipo, aviso });
    return r.erro ? { tipo, erro: r.erro } : { tipo, aviso, r, naMao: totalNaMao(r) };
  });
}
