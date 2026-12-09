// Testes da calculadora de salário líquido (salario-liquido/conta.js), com os números de 2026
// (js/fiscal-2026.js). Cada caso traz a conta feita à mão no comentário. Rode na raiz: node --test
//
// Tabelas usadas à mão:
//   INSS 2026: 7,5% até 1.621,00; 9% até 2.902,84; 12% até 4.354,27; 14% até 8.475,55 (teto).
//     Faixas cheias: 1.621,00 × 7,5% = 121,575; 1.281,84 × 9% = 115,3656; 1.451,43 × 12% = 174,1716;
//     4.121,28 × 14% = 576,9792.
//   IRRF 2026: isento até 2.428,80; 7,5% (−182,16); 15% (−394,16); 22,5% (−675,49); 27,5% (−908,73).
//     Dependente 189,59; desconto simplificado 607,20; redução da Lei 15.270/2025 pelo bruto do mês.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contaLiquido, brutoPara, comAumento, anoInteiro, descontoVt, custoEmpresa } from '../salario-liquido/conta.js';

test('R$ 1.621 (salário mínimo), sem e com dependentes', () => {
  // INSS: 1.621,00 × 7,5% = 121,575 → R$ 121,58 (só a primeira faixa).
  // IR: deduções legais 121,58 < 607,20, então desconto simplificado: base 1.013,80, isenta → R$ 0.
  // Líquido: 1.621,00 − 121,58 = R$ 1.499,42. FGTS: 8% = R$ 129,68.
  for (const dependentes of [0, 2]) {
    const r = contaLiquido({ salario: 1621, dependentes });
    assert.equal(r.inss.valor, 121.58);
    assert.equal(r.inss.faixas.length, 1);
    assert.equal(r.ir.imposto, 0);
    assert.equal(r.liquido, 1499.42);
    assert.equal(r.fgts, 129.68);
  }
});

test('R$ 3.000: INSS em três faixas, IR zero', () => {
  // INSS: 121,575 + 115,3656 + (3.000 − 2.902,84) × 12% = 11,6592 → 248,5998 → R$ 248,60.
  // Sem dependentes: simplificado (607,20 > 248,60), base 2.392,80, isenta.
  // Com 2: legais 248,60 + 2 × 189,59 = 627,78 > 607,20, base 2.372,22, isenta.
  // Líquido: 3.000 − 248,60 = R$ 2.751,40.
  const r0 = contaLiquido({ salario: 3000 });
  assert.deepEqual(r0.inss.faixas.map((f) => f.valor), [121.58, 115.37, 11.66]);
  assert.equal(r0.inss.valor, 248.6);
  assert.equal(r0.ir.usouSimplificado, true);
  assert.equal(r0.ir.base, 2392.8);
  assert.equal(r0.ir.imposto, 0);
  assert.equal(r0.liquido, 2751.4);
  const r2 = contaLiquido({ salario: 3000, dependentes: 2 });
  assert.equal(r2.ir.usouSimplificado, false);
  assert.equal(r2.ir.base, 2372.22);
  assert.equal(r2.liquido, 2751.4);
});

test('R$ 5.000: imposto da tabela zerado pela redução de 2026', () => {
  // INSS: 121,575 + 115,3656 + 174,1716 + (5.000 − 4.354,27) × 14% = 90,4022 → 501,5144 → R$ 501,51.
  // IR sem dependentes: simplificado (607,20 > 501,51), base 4.392,80;
  //   tabela 4.392,80 × 22,5% − 675,49 = 312,89; redução até 312,89 → R$ 0.
  // Com 2: legais 501,51 + 379,18 = 880,69, base 4.119,31; tabela 926,84 − 675,49 = 251,35; redução → R$ 0.
  // Líquido: 5.000 − 501,51 = R$ 4.498,49.
  const r0 = contaLiquido({ salario: 5000 });
  assert.equal(r0.inss.valor, 501.51);
  assert.equal(r0.ir.impostoTabela, 312.89);
  assert.equal(r0.ir.reducao, 312.89);
  assert.equal(r0.ir.imposto, 0);
  assert.equal(r0.liquido, 4498.49);
  const r2 = contaLiquido({ salario: 5000, dependentes: 2 });
  assert.equal(r2.ir.impostoTabela, 251.35);
  assert.equal(r2.ir.imposto, 0);
  assert.equal(r2.liquido, 4498.49);
  // Alíquota efetiva: só o INSS, 501,51 / 5.000 = 10,03%.
  assert.equal(Math.round(r0.aliquotaEfetiva * 10000) / 10000, 0.1003);
});

test('R$ 7.000: redução parcial (entre R$ 5.000 e R$ 7.350)', () => {
  // INSS: 121,575 + 115,3656 + 174,1716 + (7.000 − 4.354,27) × 14% = 370,4022 → 781,5144 → R$ 781,51.
  // IR sem dependentes: legais 781,51 > 607,20, base 6.218,49; tabela 1.710,08 − 908,73 = 801,35.
  //   Redução: 978,62 − 0,133145 × 7.000 = 46,605. É meio centavo exato; a conta comum
  //   (js/impostos.js) dá R$ 46,60 por causa do ponto flutuante: 1 centavo a menos de redução.
  //   Imposto: 801,35 − 46,60 = R$ 754,75. Líquido: 7.000 − 781,51 − 754,75 = R$ 5.463,74.
  // Com 2: base 6.218,49 − 379,18 = 5.839,31; tabela 1.605,81 − 908,73 = 697,08; − 46,60 = R$ 650,48.
  //   Líquido: 7.000 − 781,51 − 650,48 = R$ 5.568,01.
  const r0 = contaLiquido({ salario: 7000 });
  assert.equal(r0.inss.valor, 781.51);
  assert.equal(r0.ir.base, 6218.49);
  assert.equal(r0.ir.impostoTabela, 801.35);
  assert.ok(Math.abs(r0.ir.reducao - 46.605) <= 0.0051);
  assert.equal(r0.ir.imposto, 754.75);
  assert.equal(r0.liquido, 5463.74);
  const r2 = contaLiquido({ salario: 7000, dependentes: 2 });
  assert.equal(r2.ir.impostoTabela, 697.08);
  assert.equal(r2.ir.imposto, 650.48);
  assert.equal(r2.liquido, 5568.01);
});

test('R$ 15.000: INSS no teto e IR cheio, sem redução', () => {
  // INSS no teto: 121,575 + 115,3656 + 174,1716 + 576,9792 = 988,0914 → R$ 988,09.
  // IR: base 15.000 − 988,09 = 14.011,91; 3.853,28 − 908,73 = R$ 2.944,55; sem redução (> 7.350).
  // Líquido: 15.000 − 988,09 − 2.944,55 = R$ 11.067,36.
  // Com 2: base 13.632,73; 3.749,00 − 908,73 = R$ 2.840,27. Líquido R$ 11.171,64.
  const r0 = contaLiquido({ salario: 15000 });
  assert.equal(r0.inss.valor, 988.09);
  assert.equal(r0.inss.base, 8475.55);
  assert.equal(r0.ir.reducao, 0);
  assert.equal(r0.ir.imposto, 2944.55);
  assert.equal(r0.liquido, 11067.36);
  const r2 = contaLiquido({ salario: 15000, dependentes: 2 });
  assert.equal(r2.ir.imposto, 2840.27);
  assert.equal(r2.liquido, 11171.64);
});

test('exemplos oficiais da Receita (rendimentos de R$ 4.500 e R$ 6.000, desconto simplificado)', () => {
  // Receita Federal, dez/2025, "orienta fontes pagadoras … a calcular a redução":
  //   R$ 4.500: base 3.892,80, tabela 200,39, redução limitada a 200,39 → R$ 0.
  //   R$ 6.000: base 5.392,80, tabela 574,29, redução 978,62 − 0,133145 × 6.000 = 179,75 → R$ 394,54.
  const a = contaLiquido({ salario: 4500 }).irSimplificado;
  assert.equal(a.base, 3892.8);
  assert.equal(a.impostoTabela, 200.39);
  assert.equal(a.imposto, 0);
  const b = contaLiquido({ salario: 6000 });
  assert.equal(b.irSimplificado.base, 5392.8);
  assert.equal(b.irSimplificado.impostoTabela, 574.29);
  assert.equal(b.irSimplificado.reducao, 179.75);
  assert.equal(b.irSimplificado.imposto, 394.54);
  // Com R$ 6.000 o INSS (641,51) passa do simplificado, então as deduções legais dão menos imposto:
  // base 5.358,49; 1.473,58 − 908,73 = 564,85; − 179,75 = R$ 385,10.
  assert.equal(b.ir.usouSimplificado, false);
  assert.equal(b.ir.imposto, 385.1);
});

test('pensão alimentícia: deduz do IR e sai do líquido', () => {
  // R$ 7.000 com pensão de R$ 1.000: base 7.000 − 781,51 − 1.000 = 5.218,49;
  //   tabela 5.218,49 × 27,5% − 908,73 = 1.435,08 − 908,73 = 526,35; − 46,60 = R$ 479,75.
  //   Líquido: 7.000 − 781,51 − 479,75 − 1.000 = R$ 4.738,74.
  const r = contaLiquido({ salario: 7000, pensao: 1000 });
  assert.equal(r.ir.base, 5218.49);
  assert.equal(r.ir.imposto, 479.75);
  assert.equal(r.liquido, 4738.74);
});

test('vale-transporte: 6% do salário, ou o custo das passagens se for menor', () => {
  // R$ 3.000: 6% = R$ 180. Passagens de R$ 150: desconta R$ 150. Passagens de R$ 400: R$ 180.
  assert.equal(descontoVt(3000, { vt: true, vtCusto: null }), 180);
  assert.equal(descontoVt(3000, { vt: true, vtCusto: 150 }), 150);
  assert.equal(descontoVt(3000, { vt: true, vtCusto: 400 }), 180);
  assert.equal(descontoVt(3000, { vt: false, vtCusto: 400 }), 0);
  // Com VT, plano de R$ 200, VR de R$ 50, sindicato de R$ 30 e outros R$ 20:
  //   2.751,40 − 180 − 200 − 50 − 30 − 20 = R$ 2.271,40. O IR não muda (nenhum deduz no mês).
  const r = contaLiquido({ salario: 3000, vt: true, saude: 200, vr: 50, sindicato: 30, outros: 20 });
  assert.equal(r.totalOpcionais, 480);
  assert.equal(r.liquido, 2271.4);
  assert.equal(r.ir.imposto, 0);
});

test('custo para a empresa (estimativa)', () => {
  // R$ 3.000 com reservas de 13º (1/12) e férias + 1/3 (1/9): 3.000 × 1,19444… = 3.583,33.
  //   Simples: × 1,08 (FGTS) = R$ 3.870,00. Outras: × 1,30 (FGTS + 20% + RAT 2%) = R$ 4.658,33.
  assert.deepEqual(custoEmpresa(3000), { simples: 3870, outras: 4658.33 });
});

test('caminho inverso: o bruto que dá o líquido pedido', () => {
  // Quem quer R$ 4.498,49 líquidos precisa de R$ 5.000 brutos (caso acima).
  assert.equal(brutoPara(4498.49), 5000);
  // O bruto achado sempre alcança o alvo e um centavo a menos não alcança.
  for (const alvo of [1500, 2751.4, 4000, 5463.74, 8000, 20000]) {
    for (const op of [{}, { dependentes: 2 }, { vt: true, saude: 300, pensao: 500 }]) {
      const b = brutoPara(alvo, op);
      assert.ok(contaLiquido({ salario: b, ...op }).liquido >= alvo, `${alvo} ${JSON.stringify(op)}`);
      assert.ok(contaLiquido({ salario: b - 0.01, ...op }).liquido < alvo, `${alvo} ${JSON.stringify(op)}`);
    }
  }
  // As entradas da página levam o salário de hoje junto: ele não pode atrapalhar a busca.
  assert.equal(brutoPara(4498.49, { salario: 3000 }), 5000);
  assert.equal(brutoPara(0), null);
});

test('aumento: quanto fica com a pessoa', () => {
  // De R$ 5.000 para R$ 5.500: INSS 501,51 + 500 × 14% = 571,51 (ainda menos que o simplificado).
  //   IR: simplificado, base 5.500 − 607,20 = 4.892,80; 1.345,52 − 908,73 = 436,79;
  //   redução 978,62 − 0,133145 × 5.500 = 246,32 → R$ 190,47.
  //   Líquido 5.500 − 571,51 − 190,47 = 4.738,02. Ganho: 4.738,02 − 4.498,49 = R$ 239,53 (48% do aumento).
  const a = comAumento({ salario: 5000 }, { valor: 500 });
  assert.equal(a.depois.inss.valor, 571.51);
  assert.equal(a.depois.ir.imposto, 190.47);
  assert.equal(a.ganho, 239.53);
  // 10% dá o mesmo aumento de R$ 500.
  assert.equal(comAumento({ salario: 5000 }, { porcentagem: 0.1 }).ganho, 239.53);
  assert.equal(comAumento({ salario: 5000 }, { valor: 0 }), null);
});

test('ano inteiro: 13º em duas parcelas e férias com 1/3', () => {
  // R$ 5.000. 13º: 1ª parcela 2.500 sem desconto. INSS do 13º 501,51.
  //   IR do 13º só com deduções legais: base 4.498,49; 1.012,16 − 675,49 = 336,67; redução 312,89 → R$ 23,78.
  //   2ª parcela: 2.500 − 501,51 − 23,78 = R$ 1.974,71. 13º líquido R$ 4.474,71.
  // Férias: 5.000 × 4/3 = 6.666,67. INSS 121,575 + 115,3656 + 174,1716 + 2.312,40 × 14% = 323,736 → 734,85.
  //   IR: base 5.931,82; 1.631,25 − 908,73 = 722,52; redução 978,62 − 887,63 = 90,99 → R$ 631,53.
  //   Líquido 6.666,67 − 734,85 − 631,53 = R$ 5.300,29.
  // Ano: 11 × 4.498,49 + 5.300,29 + 4.474,71 = 49.483,39 + 9.775,00 = R$ 59.258,39.
  // FGTS: 8% × (11 × 5.000 + 6.666,67 + 5.000) = 8% × 66.666,67 = R$ 5.333,33.
  const a = anoInteiro({ salario: 5000 });
  assert.equal(a.decimo.primeira, 2500);
  assert.equal(a.decimo.ir, 23.78);
  assert.equal(a.decimo.segunda, 1974.71);
  assert.equal(a.ferias.inss, 734.85);
  assert.equal(a.ferias.ir, 631.53);
  assert.equal(a.ferias.liquido, 5300.29);
  assert.equal(a.bolso, 59258.39);
  assert.equal(a.fgts, 5333.33);
  // No mês de férias o vale-transporte não sai; o plano de saúde sai.
  const b = anoInteiro({ salario: 5000, vt: true, saude: 100 });
  assert.equal(b.ferias.descontos, 100);
});

test('entradas vazias ou estranhas não quebram a conta', () => {
  const r = contaLiquido({ salario: null, dependentes: -3, saude: NaN });
  assert.equal(r.liquido, 0);
  assert.equal(r.aliquotaEfetiva, 0);
  assert.equal(contaLiquido({}).bruto, 0);
});

test('prévia da inicial: o líquido do salário digitado, com o link já preenchido', async () => {
  const { default: previa } = await import('../js/previas/salario-liquido.js');
  // R$ 5.000: líquido R$ 4.498,49 (caso acima).
  const p = previa(5000);
  assert.equal(p.valor, 4498.49);
  assert.equal(p.href, '/salario-liquido/#salario=5000');
  assert.equal(previa(0), null);
});
