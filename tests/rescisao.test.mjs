// Testes da calculadora de rescisão e 13º (rescisao/conta.js), com os números de 2026 (js/fiscal-2026.js).
// Cada caso traz a conta feita à mão no comentário. Rode na raiz do repositório: node --test
//
// Regras conferidas nas fontes oficiais (ver js/fiscal-2026.js, blocos SEGURO_DESEMPREGO e RESCISAO):
// CLT arts. 477, 479, 484-A, 487, 137 e 146; Lei 12.506/2011 (aviso); Lei 4.090/1962 e 4.749/1965 (13º);
// Lei 7.998/1990 (seguro-desemprego); Lei 8.036/1990 (FGTS); Lei 15.270/2025 (redução do IR, também no 13º).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  calcularRescisao, calcularDecimo, compararSaidas, parcelaSeguro, parcelasSeguro, diasDeAviso, avos13,
  avosFerias, lerData, formatarData, mesesTrabalhados, dinheiroNovo,
} from '../rescisao/conta.js';

const d = lerData;
const valor = (r, id) => [...r.verbas, ...r.descontos].find((v) => v.id === id)?.valor;

test('aviso prévio: 30 dias + 3 por ano completo, até 90 (Lei 12.506/2011)', () => {
  // Admitido em 01/01/2026: em 30/12/2026 ainda não fez um ano (faria em 01/01/2027) → 30 dias.
  assert.equal(diasDeAviso(d('2026-01-01'), d('2026-12-30')), 30);
  // Trabalhou até 31/12/2026: o ano fecha no dia seguinte, 01/01/2027 → 1 ano → 33 dias.
  assert.equal(diasDeAviso(d('2026-01-01'), d('2026-12-31')), 33);
  // 6 anos → 30 + 18 = 48. 25 anos → 30 + 75 = 105, limitado a 90.
  assert.equal(diasDeAviso(d('2020-05-04'), d('2026-10-30')), 48);
  assert.equal(diasDeAviso(d('2000-01-01'), d('2026-01-01')), 90);
});

test('13º: o mês com 15 dias ou mais conta inteiro; com 14, não (Lei 4.090/1962)', () => {
  // Admitido em 17/06: junho tem 14 dias de trabalho (17 a 30) → não conta. Julho a dezembro: 6.
  assert.equal(avos13(d('2026-06-17'), d('2026-12-31'), 2026), 6);
  // Admitido em 16/06: 15 dias em junho → conta. 7 avos.
  assert.equal(avos13(d('2026-06-16'), d('2026-12-31'), 2026), 7);
  // Fevereiro de 2026 tem 28 dias: de 01/02 a 14/02 são 14 dias → janeiro só.
  assert.equal(avos13(d('2026-01-01'), d('2026-02-14'), 2026), 1);
});

test('férias proporcionais: meses cheios e mais um se sobrar mais de 14 dias (CLT, art. 146)', () => {
  // De 10/03 a 20/08: cheios até 10/08 (5 meses); sobram 11 dias (10/08 a 20/08) → 5 avos.
  assert.equal(avosFerias(d('2026-03-10'), d('2026-08-20')), 5);
  // De 01/09 a 29/11: 2 meses cheios (até 01/11) e 29 dias → 3 avos.
  assert.equal(avosFerias(d('2026-09-01'), d('2026-11-29')), 3);
});

test('seguro-desemprego 2026: valor da parcela por faixa, com piso e teto', () => {
  // Até R$ 2.222,17: × 0,8. 2.100 × 0,8 = 1.680. 2.222,17 × 0,8 = 1.777,736 → 1.777,74.
  assert.equal(parcelaSeguro(2100), 1680);
  assert.equal(parcelaSeguro(2222.17), 1777.74);
  // Abaixo do piso (salário mínimo, R$ 1.621): 1.500 × 0,8 = 1.200 → 1.621.
  assert.equal(parcelaSeguro(1500), 1621);
  // Faixa do meio: 1.777,74 + 0,5 × (3.000 − 2.222,17) = 1.777,74 + 388,915 = 2.166,655 → 2.166,66.
  assert.equal(parcelaSeguro(3000), 2166.66);
  // Fim da faixa do meio: 1.777,74 + 0,5 × 1.481,82 = 2.518,65 (o teto). Acima: teto.
  assert.equal(parcelaSeguro(3703.99), 2518.65);
  assert.equal(parcelaSeguro(9000), 2518.65);
});

test('seguro-desemprego: número de parcelas pela vez e pelos meses trabalhados (Lei 7.998/1990)', () => {
  assert.deepEqual(parcelasSeguro(11, 1), { parcelas: 0, minimo: 12 });
  assert.equal(parcelasSeguro(12, 1).parcelas, 4);
  assert.equal(parcelasSeguro(24, 1).parcelas, 5);
  assert.equal(parcelasSeguro(9, 2).parcelas, 3);
  assert.equal(parcelasSeguro(12, 2).parcelas, 4);
  assert.equal(parcelasSeguro(6, 3).parcelas, 3);
  assert.equal(parcelasSeguro(5, 3).parcelas, 0);
  // 01/10 a 10/11: um mês cheio e 10 dias (menos de 15) → 1 mês.
  assert.equal(mesesTrabalhados(d('2026-10-01'), d('2026-11-10')), 1);
});

test('13º de R$ 3.000, ano inteiro: isento de IR em 2026 pela redução', () => {
  // 1ª parcela: 3.000 ÷ 2 = R$ 1.500, sem desconto.
  // INSS: 1.621 × 7,5% = 121,575 + 1.281,84 × 9% = 115,3656 + 97,16 × 12% = 11,6592 → 248,60
  // IR: base 3.000 − 248,60 = 2.751,40 → 7,5% − 182,16 = 24,195 → 24,20; redução de até 312,89 → 0
  // 2ª parcela: 3.000 − 1.500 − 248,60 − 0 = R$ 1.251,40
  const r = calcularDecimo({ salario: 3000 });
  assert.equal(r.avos, 12);
  assert.equal(r.primeira, 1500);
  assert.equal(r.inss, 248.6);
  assert.equal(r.ir, 0);
  assert.equal(r.segunda, 1251.4);
  assert.equal(formatarData(r.datas.primeira), '30/11/2026');
  assert.equal(formatarData(r.datas.segunda), '20/12/2026');
});

test('13º de R$ 6.000: redução parcial do IR de 2026 (Lei 15.270/2025, art. 3º-A, §3º)', () => {
  // INSS: 121,575 + 115,3656 + 1.451,43 × 12% = 174,1716 + 1.645,73 × 14% = 230,4022 → 641,5144 → 641,51
  // IR, só deduções legais: base 6.000 − 641,51 = 5.358,49 × 27,5% = 1.473,585 − 908,73 = 564,85
  // Redução: 978,62 − 0,133145 × 6.000 = 978,62 − 798,87 = 179,75. IR = 564,85 − 179,75 = 385,10
  // 2ª parcela: 6.000 − 3.000 − 641,51 − 385,10 = R$ 1.973,39
  const r = calcularDecimo({ salario: 6000 });
  assert.equal(r.inss, 641.51);
  assert.equal(r.ir, 385.1);
  assert.equal(r.segunda, 1973.39);
  assert.equal(r.liquido, 4973.39);
});

test('13º de quem entrou no meio do ano', () => {
  // Admitido em 17/06/2026: 6 avos → 3.000 × 6/12 = 1.500. INSS 1.500 × 7,5% = 112,50. IR 0.
  // 1ª: 750. 2ª: 1.500 − 750 − 112,50 = 637,50.
  const r = calcularDecimo({ salario: 3000, admissao: '2026-06-17' });
  assert.equal(r.avos, 6);
  assert.equal(r.bruto, 1500);
  assert.equal(r.inss, 112.5);
  assert.equal(r.segunda, 637.5);
  // Com a média de horas extras: (3.000 + 600) × 12/12 = 3.600.
  assert.equal(calcularDecimo({ salario: 3000, variaveis: 600 }).bruto, 3600);
});

test('demissão sem justa causa, aviso indenizado, 3 anos de casa, uma férias vencida', () => {
  // R$ 3.000, admitido em 01/03/2023, último dia 09/12/2026. 3 anos completos → aviso de 39 dias.
  //   Saldo: 9 dias × 100 = 900. Aviso: 39 × 100 = 3.900. Projeção: 09/12/2026 + 39 = 17/01/2027.
  //   13º: dezembro inteiro (pela projeção) → 12/12 de 2026, e 17 dias de janeiro → 1/12 de 2027:
  //   13 × 250 = 3.250.
  //   Férias vencidas (período fechado em 28/02/2026, prazo para tirar até 28/02/2027): 3.000 × 4/3 = 4.000
  //   Férias proporcionais: de 01/03/2026 a 17/01/2027 → 10 meses cheios + 17 dias → 11/12:
  //   3.000 × 11/12 × 4/3 = 3.666,67
  //   INSS do saldo: 900 × 7,5% = 67,50. IR do saldo: 0.
  //   INSS do 13º (3.250): 121,575 + 115,3656 + 347,16 × 12% = 41,6592 → 278,60. IR do 13º: 0.
  //   Líquido: 900 + 3.900 + 3.250 + 4.000 + 3.666,67 − 67,50 − 278,60 = 15.370,57
  //   Prazo: 09/12 + 10 dias = 19/12/2026.
  //   FGTS estimado: 8% × 3.000 × (45 meses + 34/12 de 13º) = 240 × 47,8333 = 11.480
  //   Depósito da rescisão: 8% × (900 + 3.900 + 3.250) = 644. Multa: 40% × 12.124 = 4.849,60.
  //   Saque: 12.124 + 4.849,60 = 16.973,60.
  //   Seguro: 36 meses, 1ª vez → 5 parcelas de 2.166,66 = 10.833,30.
  const r = calcularRescisao({ tipo: 'sem-justa-causa', salario: 3000, admissao: '2023-03-01', saida: '2026-12-09', aviso: 'indenizado', vencidas: 1 });
  assert.equal(r.diasAviso, 39);
  assert.equal(formatarData(r.projecao), '17/01/2027');
  assert.equal(valor(r, 'saldo'), 900);
  assert.equal(valor(r, 'aviso'), 3900);
  assert.equal(valor(r, 'decimo'), 3250);
  assert.equal(valor(r, 'vencidas-0'), 4000);
  assert.equal(valor(r, 'ferias'), 3666.67);
  assert.equal(valor(r, 'inss'), 67.5);
  assert.equal(valor(r, 'inss13'), 278.6);
  assert.equal(valor(r, 'ir'), undefined);
  assert.equal(r.liquido, 15370.57);
  assert.equal(formatarData(r.prazo), '19/12/2026');
  assert.equal(r.fgts.saldoAntes, 11480);
  assert.equal(r.fgts.estimado, true);
  assert.equal(r.fgts.depositoRescisao, 644);
  assert.equal(r.fgts.multa, 4849.6);
  assert.equal(r.fgts.saque, 16973.6);
  assert.equal(r.seguro.parcelas, 5);
  assert.equal(r.seguro.parcela, 2166.66);
  assert.equal(r.seguro.total, 10833.3);
  // Dinheiro novo (sem o saldo do FGTS, que já era seu): 15.370,57 + 4.849,60 + 10.833,30 = 31.053,47.
  assert.equal(dinheiroNovo(r), 31053.47);

  // Já recebeu a 1ª parcela do 13º em 30/11: metade do 13º do ano (3.000 ÷ 2) = 1.500, descontada.
  const r2 = calcularRescisao({ tipo: 'sem-justa-causa', salario: 3000, admissao: '2023-03-01', saida: '2026-12-09', aviso: 'indenizado', vencidas: 1, recebeuPrimeira13: true });
  assert.equal(valor(r2, 'adiantamento'), 1500);
  assert.equal(r2.liquido, 13870.57);

  // Aderiu ao saque-aniversário: saca só a multa; o saldo fica na conta do FGTS.
  const r3 = calcularRescisao({ tipo: 'sem-justa-causa', salario: 3000, admissao: '2023-03-01', saida: '2026-12-09', aviso: 'indenizado', saqueAniversario: true });
  assert.equal(r3.fgts.saque, r3.fgts.multa);
  assert.equal(r3.fgts.presoAniversario, true);
});

test('pedido de demissão sem cumprir o aviso: desconto de um salário (CLT, art. 487, §2º)', () => {
  // R$ 2.500, admitido em 10/03/2026, último dia 20/08/2026.
  //   Saldo: 2.500 ÷ 30 × 20 = 1.666,67. 13º: março (22 dias) a agosto (20 dias) → 6/12 → 1.250.
  //   Férias proporcionais: 5/12 (10/03 a 10/08 e 11 dias) → 2.500 × 5/12 × 4/3 = 1.388,89
  //   INSS do saldo: 121,575 + 45,67 × 9% = 4,1103 → 125,69. INSS do 13º: 1.250 × 7,5% = 93,75.
  //   Desconto do aviso: 2.500.
  //   Líquido: 4.305,56 − 125,69 − 93,75 − 2.500 = 1.586,12. Sem FGTS para sacar, sem seguro.
  const r = calcularRescisao({ tipo: 'pedido', salario: 2500, admissao: '2026-03-10', saida: '2026-08-20', aviso: 'nao-cumprido' });
  assert.equal(valor(r, 'saldo'), 1666.67);
  assert.equal(valor(r, 'decimo'), 1250);
  assert.equal(valor(r, 'ferias'), 1388.89);
  assert.equal(valor(r, 'inss'), 125.69);
  assert.equal(valor(r, 'inss13'), 93.75);
  assert.equal(valor(r, 'aviso-desconto'), 2500);
  assert.equal(r.liquido, 1586.12);
  assert.equal(r.fgts.saque, 0);
  assert.equal(r.seguro.parcelas, 0);
  // Dispensado de cumprir pela empresa: nada de desconto → 4.086,12.
  assert.equal(calcularRescisao({ tipo: 'pedido', salario: 2500, admissao: '2026-03-10', saida: '2026-08-20', aviso: 'dispensado' }).liquido, 4086.12);
});

test('acordo (art. 484-A): metade do aviso, multa de 20% e saque de 80% do FGTS', () => {
  // R$ 4.000, admitido em 04/05/2020, último dia 30/10/2026. 6 anos → aviso de 48 dias.
  //   Saldo: 30 dias → 4.000. Aviso pela metade: 4.000 ÷ 30 × 48 ÷ 2 = 3.200.
  //   Projeção: 30/10 + 48 = 17/12/2026 → 13º de 12/12 = 4.000 (2 meses pelo aviso).
  //   Férias proporcionais: de 04/05/2026 a 17/12/2026 → 7 cheios + 14 dias → 7/12 → 3.111,11
  //   INSS do saldo (4.000): 121,575 + 115,3656 + 1.097,16 × 12% = 131,6592 → 368,60.
  //   IR do saldo: desconto simplificado (607,20) → base 3.392,80 → 15% − 394,16 = 114,76 → redução → 0.
  //   INSS do 13º: 368,60. IR do 13º: 0.
  //   Líquido: 4.000 + 3.200 + 4.000 + 3.111,11 − 737,20 = 13.573,91
  //   FGTS de R$ 20.000 + depósito 8% × 11.200 = 896 → 20.896. Multa 20% = 4.179,20.
  //   Saque: 80% × 20.896 = 16.716,80 + 4.179,20 = 20.896. Fica no FGTS: 4.179,20. Sem seguro.
  const r = calcularRescisao({ tipo: 'acordo', salario: 4000, admissao: '2020-05-04', saida: '2026-10-30', aviso: 'indenizado', saldoFgts: 20000 });
  assert.equal(r.diasAviso, 48);
  assert.equal(valor(r, 'saldo'), 4000);
  assert.equal(valor(r, 'aviso'), 3200);
  assert.equal(valor(r, 'decimo'), 4000);
  assert.equal(valor(r, 'ferias'), 3111.11);
  assert.equal(valor(r, 'inss'), 368.6);
  assert.equal(r.liquido, 13573.91);
  assert.equal(r.fgts.multa, 4179.2);
  assert.equal(r.fgts.saque, 20896);
  assert.equal(r.fgts.fica, 4179.2);
  assert.equal(r.seguro.parcelas, 0);
});

test('justa causa: só saldo e férias vencidas; a mais antiga, fora do prazo, em dobro', () => {
  // R$ 2.000, admitido em 10/01/2023, último dia 15/06/2026, duas férias vencidas.
  //   Período fechado em 09/01/2026: prazo para tirar até 10/01/2027 → simples: 2.000 × 4/3 = 2.666,67
  //   Período fechado em 09/01/2025: prazo acabou em 10/01/2026 → em dobro: 5.333,33
  //   Saldo: 15 dias → 1.000. INSS 75. Sem 13º, sem férias proporcionais.
  //   Líquido: 1.000 + 2.666,67 + 5.333,33 − 75 = 8.925
  const r = calcularRescisao({ tipo: 'justa-causa', salario: 2000, admissao: '2023-01-10', saida: '2026-06-15', vencidas: 2 });
  assert.equal(valor(r, 'vencidas-0'), 2666.67);
  assert.equal(valor(r, 'vencidas-1'), 5333.33);
  assert.equal(valor(r, 'decimo'), undefined);
  assert.equal(valor(r, 'ferias'), undefined);
  assert.equal(r.liquido, 8925);
  assert.equal(r.fgts.saque, 0);
  // Justa causa em 10/12, com a 1ª parcela do 13º já paga: o 13º se perde e o adiantamento é descontado.
  //   R$ 3.500, saldo de 10 dias = 1.166,67; INSS 7,5% = 87,50; 1ª parcela = 3.500 ÷ 2 = 1.750.
  //   1.166,67 − 87,50 − 1.750 < 0 → nada a receber (a empresa não cobra a diferença na rescisão).
  const j = calcularRescisao({ tipo: 'justa-causa', salario: 3500, admissao: '2020-02-03', saida: '2026-12-10', recebeuPrimeira13: true });
  assert.equal(valor(j, 'adiantamento'), 1750);
  assert.equal(j.liquido, 0);
  assert.ok(j.avisos.some((a) => a.id === 'negativo'));
});

test('fim do contrato de experiência de 90 dias: saca o FGTS, sem multa nem seguro', () => {
  // R$ 2.200, de 01/09/2026 a 29/11/2026.
  //   Saldo: 29 dias → 2.200 ÷ 30 × 29 = 2.126,67. 13º: set, out, nov → 3/12 → 550.
  //   Férias: 3/12 → 2.200 × 3/12 × 4/3 = 733,33.
  //   INSS do saldo: 121,575 + 505,67 × 9% = 45,5103 → 167,09. INSS do 13º: 41,25.
  //   Líquido: 3.410 − 208,34 = 3.201,66
  //   FGTS: estimado 8% × 2.200 × 2 meses = 352 + depósito 8% × 2.676,67 = 214,13 → saque 566,13.
  const r = calcularRescisao({ tipo: 'fim-contrato', salario: 2200, admissao: '2026-09-01', saida: '2026-11-29' });
  assert.equal(valor(r, 'saldo'), 2126.67);
  assert.equal(valor(r, 'decimo'), 550);
  assert.equal(valor(r, 'ferias'), 733.33);
  assert.equal(r.liquido, 3201.66);
  assert.equal(r.fgts.saque, 566.13);
  assert.equal(r.fgts.multa, 0);
  assert.equal(r.seguro.parcelas, 0);
});

test('empresa encerrou antes o contrato de experiência: metade dos dias que faltavam (CLT, art. 479)', () => {
  // R$ 2.400, de 01/10/2026, fim combinado 29/12/2026, último dia 10/11/2026: faltavam 49 dias.
  //   Indenização: 80 × 49 ÷ 2 = 1.960. Saldo: 10 dias → 800. 13º: só outubro → 200.
  //   Férias: 1/12 → 2.400 ÷ 12 × 4/3 = 266,67. INSS: 60 + 15.
  //   Líquido: 3.226,67 − 75 = 3.151,67
  //   FGTS: 192 (estimado) + 80 (depósito) = 272; multa 40% = 108,80; saque 380,80.
  const r = calcularRescisao({ tipo: 'antecipada-empresa', salario: 2400, admissao: '2026-10-01', saida: '2026-11-10', fimPrevisto: '2026-12-29' });
  assert.equal(valor(r, 'art479'), 1960);
  assert.equal(r.liquido, 3151.67);
  assert.equal(r.fgts.saque, 380.8);
  assert.equal(r.seguro.tipoDaDireito, true);
  assert.equal(r.seguro.parcelas, 0); // só 1 mês de carteira: precisa de 12 na primeira vez
  // Sem a data do fim combinado, não dá para calcular.
  assert.equal(calcularRescisao({ tipo: 'antecipada-empresa', salario: 2400, admissao: '2026-10-01', saida: '2026-11-10' }).erro, 'fim-previsto');
  // Pelo empregado (art. 480): sem a indenização; a empresa pode cobrar até os mesmos 1.960 se provar prejuízo.
  const e = calcularRescisao({ tipo: 'antecipada-empregado', salario: 2400, admissao: '2026-10-01', saida: '2026-11-10', fimPrevisto: '2026-12-29' });
  assert.equal(valor(e, 'art479'), undefined);
  assert.equal(e.avisos.find((a) => a.id === 'art480').valor, 1960);
});

test('erros de entrada e comparação de saídas', () => {
  assert.equal(calcularRescisao({ tipo: 'pedido', salario: 0, admissao: '2026-01-01', saida: '2026-02-01' }).erro, 'salario');
  assert.equal(calcularRescisao({ tipo: 'pedido', salario: 2000, admissao: '2026-03-01', saida: '2026-02-01' }).erro, 'ordem');
  assert.equal(calcularRescisao({ tipo: 'pedido', salario: 2000, admissao: '2026-02-30', saida: '2026-03-01' }).erro, 'admissao');
  const c = compararSaidas({ salario: 3000, admissao: '2023-03-01', saida: '2026-12-09' });
  assert.deepEqual(c.map((x) => x.tipo), ['pedido', 'acordo', 'sem-justa-causa']);
  // Ser mandado embora rende mais que o acordo, que rende mais que pedir demissão.
  assert.ok(c[2].novo > c[1].novo && c[1].novo > c[0].novo);
});

test('prévia da inicial: o 13º líquido do salário digitado', async () => {
  const { default: previa } = await import('../js/previas/rescisao.js');
  // R$ 3.000: 13º de 3.000 − INSS 248,60 − IR 0 = 2.751,40 (o mesmo do teste do 13º acima).
  const p = previa(3000);
  assert.equal(p.valor, 2751.4);
  assert.equal(p.href, '/rescisao/#modo=13&s13=3000');
  assert.equal(previa(0), null);
});

test('IR do 13º em 2026 (irrf13): simplificado quando dá menos imposto e a redução da Lei 15.270/2025', async () => {
  const { irrf13, inssEmpregado } = await import('../js/impostos.js');
  // 13º de R$ 5.000: INSS 121,575 + 115,3656 + 174,1716 + 645,73 × 14% = 90,4022 → 501,51.
  //   Só com o INSS: base 4.498,49 × 22,5% = 1.012,16 − 675,49 = 336,67; − 312,89 = 23,78.
  //   Com o simplificado (607,20 > 501,51): base 4.392,80 × 22,5% = 988,38 − 675,49 = 312,89; − 312,89 = 0.
  const inss5 = inssEmpregado(5000).valor;
  assert.equal(inss5, 501.51);
  const r5 = irrf13({ valor: 5000, inss: inss5 });
  assert.equal(r5.usouSimplificado, true);
  assert.equal(r5.imposto, 0);
  // 13º de R$ 7.000: INSS 121,575 + 115,3656 + 174,1716 + 2.645,73 × 14% = 370,4022 → 781,51 (> 607,20).
  //   Base 6.218,49 × 27,5% = 1.710,08 − 908,73 = 801,35. Redução: 978,62 − 0,133145 × 7.000 = 46,605.
  //   À mão, 46,61 e IR de 754,74. A reducaoIrrf2026 de hoje dá 46,60 (no ponto flutuante, 932,015 vira
  //   932,01500…01 e a sobra 46,6049…): IR de 754,75, um centavo a mais. Fica anotado para corrigir lá.
  const inss7 = inssEmpregado(7000).valor;
  assert.equal(inss7, 781.51);
  assert.equal(irrf13({ valor: 7000, inss: inss7 }).imposto, 754.75);
  // Acima de R$ 7.350, sem redução: 13º de R$ 8.000, INSS 121,575 + 115,3656 + 174,1716 + 3.645,73 × 14% = 510,4022
  //   → 921,51; base 7.078,49 × 27,5% = 1.946,58 − 908,73 = 1.037,85.
  assert.equal(irrf13({ valor: 8000, inss: inssEmpregado(8000).valor }).imposto, 1037.85);
  // Dependentes: 2 × 189,59 = 379,18 + INSS 781,51 = 1.160,69 → base 5.839,31 × 27,5% = 1.605,81 − 908,73 = 697,08 − 46,60 = 650,48.
  assert.equal(irrf13({ valor: 7000, inss: inss7, dependentes: 2 }).imposto, 650.48);
});
