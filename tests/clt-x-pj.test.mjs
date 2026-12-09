// Testes da calculadora CLT x PJ (clt-x-pj/conta.js), com os números de 2026 (js/fiscal-2026.js).
// Cada caso traz a conta feita à mão no comentário. Rode na raiz do repositório: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compararCltPj, contaClt, contaPj, tetoMei, irPlr, proLaboreAutomatico, valorPjPara, arredondarPedido } from '../clt-x-pj/conta.js';

test('salário baixo, isento de IR em 2026: CLT de R$ 2.000 x MEI de R$ 2.500', () => {
  // CLT, R$ 2.000,00, sem dependentes nem benefícios.
  //   INSS do mês: 1.621,00 × 7,5% = 121,575 + (2.000 − 1.621) × 9% = 34,11 → 155,685 → R$ 155,69
  //   IR do mês: desconto simplificado (607,20 > 155,69): base 1.392,80, isenta → R$ 0
  //   Líquido do mês: 2.000 − 155,69 = R$ 1.844,31
  //   Férias: 2.000 × 4/3 = R$ 2.666,67
  //     INSS: 121,575 + (2.666,67 − 1.621) × 9% = 94,1103 → 215,6853 → R$ 215,69
  //     IR: base 2.666,67 − 607,20 = 2.059,47, isenta → R$ 0. Líquido R$ 2.450,98
  //   13º: INSS R$ 155,69; IR só com deduções legais: base 1.844,31, isenta → R$ 0. Líquido R$ 1.844,31
  //   No bolso: 11 × 1.844,31 + 2.450,98 + 1.844,31 = 20.287,41 + 4.295,29 = R$ 24.582,70
  //   FGTS: 8% × (11 × 2.000 + 2.666,67 + 2.000) = 8% × 26.666,67 = R$ 2.133,33
  //   Total do ano: 24.582,70 + 2.133,33 = R$ 26.716,03
  const clt = contaClt({ salario: 2000 });
  assert.equal(clt.mes.inss, 155.69);
  assert.equal(clt.mes.ir, 0);
  assert.equal(clt.ferias.inss, 215.69);
  assert.equal(clt.ferias.ir, 0);
  assert.equal(clt.decimo.ir, 0);
  assert.equal(clt.bolso, 24582.7);
  assert.equal(clt.fgts, 2133.33);
  assert.equal(clt.total, 26716.03);

  // MEI, R$ 2.500 por mês, 30 dias de férias sem faturar: 11 meses = R$ 27.500 (cabe nos R$ 81.000).
  //   DAS de serviços: 86,05 × 12 = R$ 1.032,60; sem contador.
  //   No bolso: 27.500 − 1.032,60 = R$ 26.467,40
  //   Diferença: 26.467,40 − 26.716,03 = −R$ 248,63: a CLT ganha.
  const r = compararCltPj({ clt: 2000, pj: 2500, regime: 'mei' });
  assert.equal(r.pj.regime, 'mei');
  assert.equal(r.pj.faturamento, 27500);
  assert.equal(r.pj.das, 1032.6);
  assert.equal(r.pj.bolso, 26467.4);
  assert.equal(r.diferenca, -248.63);
  assert.equal(r.vencedor, 'clt');
  // Equilíbrio: 11 × V − 1.032,60 ≥ 26.716,03 → V ≥ 2.522,60 → R$ 2.523
  assert.equal(r.equilibrio, 2523);
});

test('salário alto: CLT de R$ 15.000 x PJ de R$ 20.000 no Simples com fator R', () => {
  // CLT, R$ 15.000,00, sem dependentes nem benefícios.
  //   INSS: teto, R$ 988,09
  //   IR do mês: deduções legais (988,09 > 607,20): base 14.011,91 × 27,5% − 908,73 = 2.944,545 → R$ 2.944,55
  //     (acima de R$ 7.350, sem redução). Líquido: 15.000 − 988,09 − 2.944,55 = R$ 11.067,36
  //   Férias: R$ 20.000; INSS 988,09; IR: 19.011,91 × 27,5% − 908,73 = 4.319,545 → R$ 4.319,55.
  //     Líquido R$ 14.692,36
  //   13º: igual ao mês, líquido R$ 11.067,36
  //   No bolso: 11 × 11.067,36 + 14.692,36 + 11.067,36 = 121.740,96 + 25.759,72 = R$ 147.500,68
  //   FGTS: 8% × (165.000 + 20.000 + 15.000) = R$ 16.000. Total: R$ 163.500,68
  const clt = contaClt({ salario: 15000 });
  assert.equal(clt.mes.ir, 2944.55);
  assert.equal(clt.ferias.ir, 4319.55);
  assert.equal(clt.bolso, 147500.68);
  assert.equal(clt.total, 163500.68);

  // PJ, R$ 20.000 por mês, 11 meses: faturamento R$ 220.000.
  //   Pró-labore automático: 28% × 220.000 ÷ 12 = 5.133,33 → R$ 5.134 (fator R 28,004%: anexo III)
  //   Simples, anexo III, 2ª faixa: (220.000 × 11,2% − 9.360) ÷ 220.000 = 15.280 ÷ 220.000 → DAS R$ 15.280
  //   INSS do pró-labore: 5.134 × 11% = R$ 564,74 por mês
  //   IR do pró-labore: simplificado (607,20 > 564,74): base 4.526,80 × 22,5% − 675,49 = R$ 343,04;
  //     redução: 978,62 − 0,133145 × 5.134 = 295,0536 → R$ 295,05; imposto: R$ 47,99 por mês
  //   Contador: 300 × 12 = R$ 3.600
  //   No bolso: 220.000 − 15.280 − 12 × 564,74 − 12 × 47,99 − 3.600
  //           = 220.000 − 15.280 − 6.776,88 − 575,88 − 3.600 = R$ 193.767,24
  //   Diferença: 193.767,24 − 163.500,68 = R$ 30.266,56 a mais no PJ
  const r = compararCltPj({ clt: 15000, pj: 20000 });
  assert.equal(r.pj.proLabore, 5134);
  assert.equal(r.pj.anexo, 'III');
  assert.equal(r.pj.das, 15280);
  assert.equal(r.pj.proLaboreInss, 564.74);
  assert.equal(r.pj.proLaboreIr, 47.99);
  assert.equal(r.pj.bolso, 193767.24);
  assert.equal(r.diferenca, 30266.56);
  assert.equal(r.vencedor, 'pj');
  // O equilíbrio dá o mesmo bolso da CLT, e um real a menos já não dá.
  assert.ok(contaPj({ valor: r.equilibrio }).bolso >= clt.total);
  assert.ok(contaPj({ valor: r.equilibrio - 1 }).bolso < clt.total);
});

test('benefícios e PLR entram no lado da CLT', () => {
  // VR de R$ 800 (11 meses: no mês de férias não vem) e plano de saúde de R$ 600 (12 meses):
  //   800 × 11 + 600 × 12 = 8.800 + 7.200 = R$ 16.000 a mais no total
  const sem = contaClt({ salario: 6500 });
  const com = contaClt({ salario: 6500, vr: 800, saude: 600 });
  assert.equal(com.beneficios, 16000);
  assert.equal(com.total, Math.round((sem.total + 16000) * 100) / 100);
  // PLR: tabela exclusiva. R$ 8.000: isenta. R$ 12.000: 12.000 × 15% − 1.360,25 = R$ 439,75
  assert.equal(irPlr(8000), 0);
  assert.equal(irPlr(12000), 439.75);
  const plr = contaClt({ salario: 6500, plr: 12000 });
  assert.equal(plr.bolso, Math.round((sem.bolso + 12000 - 439.75) * 100) / 100);
});

test('MEI acima do limite cai no Simples e avisa', () => {
  // R$ 9.000 × 11 = R$ 99.000 > R$ 81.000
  const pj = contaPj({ valor: 9000, regime: 'mei' });
  assert.equal(pj.regime, 'iii');
  assert.ok(pj.avisos.includes('mei-passou'));
});

test('anexo V com pró-labore de um salário mínimo', () => {
  // R$ 10.000 × 11 = 110.000; pró-labore R$ 1.621 (fator R 17,7%): anexo V, 1ª faixa, 15,5%
  //   DAS: 110.000 × 15,5% = R$ 17.050
  const pj = contaPj({ valor: 10000, regime: 'v' });
  assert.equal(pj.proLabore, 1621);
  assert.equal(pj.anexo, 'V');
  assert.equal(pj.das, 17050);
  // Pró-labore baixo demais pedido no anexo III cai no V, com aviso.
  const caiu = contaPj({ valor: 10000, regime: 'iii', proLabore: 2000 });
  assert.equal(caiu.anexo, 'V');
  assert.ok(caiu.avisos.includes('caiu-no-v'));
});

test('férias do PJ e peças auxiliares', () => {
  // Sem férias: 12 meses. 60 dias: 10 meses.
  assert.equal(contaPj({ valor: 5000, ferias: 0 }).faturamento, 60000);
  assert.equal(contaPj({ valor: 5000, ferias: 60 }).faturamento, 50000);
  // Pró-labore automático nunca fica abaixo do mínimo.
  assert.equal(proLaboreAutomatico(30000, 'iii'), 1621);
  assert.equal(arredondarPedido(9601), 9650);
  assert.equal(arredondarPedido(9650), 9650);
  // Sem um dos dois valores, não há resposta.
  assert.equal(compararCltPj({ clt: 5000 }), null);
  // Com custos fixos (pró-labore com INSS, contador), um PJ pequeno demais fica no negativo.
  assert.ok(valorPjPara(0) > 0);
});

test('negociar: o pedido dá a CLT mais a margem', () => {
  const r = compararCltPj({ clt: 6500, pj: 9000, margem: 0.2 });
  assert.ok(contaPj({ valor: r.pedido }).bolso >= r.clt.total * 1.2);
  assert.equal(r.pedido % 50, 0);
});

test('FAQ do JSON-LD igual ao texto visível da página', async () => {
  const { readFile } = await import('node:fs/promises');
  const html = await readFile(new URL('../clt-x-pj/index.html', import.meta.url), 'utf8');
  const json = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const faq = json['@graph'].find((x) => x['@type'] === 'FAQPage').mainEntity;
  const visiveis = [...html.matchAll(/<details class="faq-item">\s*<summary>(.*?)<\/summary>\s*<p>(.*?)<\/p>/g)];
  assert.equal(faq.length, visiveis.length);
  faq.forEach((q, i) => {
    assert.equal(q.name, visiveis[i][1]);
    assert.equal(q.acceptedAnswer.text, visiveis[i][2]);
  });
});

test('campo de dinheiro: "3.200" digitado é milhar, não R$ 3,20', async () => {
  const { virgulaDeMilhar } = await import('../js/campo-dinheiro.js');
  // O ponto digitado vira vírgula; com 3 dígitos depois dela, era milhar.
  assert.deepEqual(virgulaDeMilhar('3,200', 5), { texto: '3200', cursor: 4 });
  assert.deepEqual(virgulaDeMilhar('1.000,000', 9), { texto: '1.000000', cursor: 8 });
  // Duas casas continuam sendo centavos.
  assert.deepEqual(virgulaDeMilhar('3,20', 4), { texto: '3,20', cursor: 4 });
});

test('anexo V pedido, mas o pró-labore mínimo já dá fator R: fica no III e avisa', () => {
  // R$ 4.500 × 11 = 49.500; pró-labore 1.621 × 12 = 19.452; fator R 39,3% ≥ 28%: anexo III
  const pj = contaPj({ valor: 4500, regime: 'v' });
  assert.equal(pj.anexo, 'III');
  assert.ok(pj.avisos.includes('ficou-no-iii'));
  assert.ok(contaPj({ valor: 2000, regime: 'mei' }).avisos.includes('mei-atividade'));
});

test('equilíbrio no MEI com o degrau do limite: CLT de R$ 6.000', () => {
  // CLT, R$ 6.000,00, sem dependentes nem benefícios.
  //   INSS: 121,575 + 115,3656 + 174,1716 + (6.000 − 4.354,27) × 14% = 230,4022 → R$ 641,51
  //   IR do mês: deduções legais (641,51 > 607,20): base 5.358,49 × 27,5% − 908,73 = R$ 564,85;
  //     redução: 978,62 − 0,133145 × 6.000 = R$ 179,75; imposto R$ 385,10. Líquido R$ 4.973,39
  //   Férias R$ 8.000: INSS R$ 921,51; IR 7.078,49 × 27,5% − 908,73 = R$ 1.037,85 (sem redução
  //     acima de R$ 7.350). Líquido R$ 6.040,64
  //   13º: líquido R$ 4.973,39 (mesmo IR do mês, com a redução)
  //   No bolso: 11 × 4.973,39 + 6.040,64 + 4.973,39 = R$ 65.721,32; FGTS 8% × 80.000 = R$ 6.400
  //   Total: R$ 72.121,32
  const r = compararCltPj({ clt: 6000, pj: 7000, regime: 'mei' });
  assert.equal(r.clt.total, 72121.32);
  // MEI, 11 meses: bolso = 11 × V − 1.032,60 ≥ 72.121,32 → V ≥ 6.650,35 → equilíbrio R$ 6.651
  assert.equal(r.equilibrio, 6651);
  assert.ok(contaPj({ valor: 6651, regime: 'mei' }).bolso >= r.clt.total);
  assert.ok(contaPj({ valor: 6650, regime: 'mei' }).bolso < r.clt.total);
  // Teto do MEI: 81.000 ÷ 11 = 7.363,6 → R$ 7.363. Com R$ 7.364 (R$ 81.004 no ano) a conta vai para o
  // Simples: DAS 6% = 4.860,24; pró-labore 1.891 (28%), INSS 208,01 × 12 = 2.496,12; contador 3.600;
  // bolso 81.004 − 4.860,24 − 2.496,12 − 3.600 = R$ 70.047,64, menos que a CLT: a CLT volta a ganhar.
  assert.equal(tetoMei({ regime: 'mei', ferias: 30 }), 7363);
  assert.equal(contaPj({ valor: 7364, regime: 'mei' }).bolso, 70047.64);
  // No Simples, o bolso é perto de 0,9092 × 11 × V − 3.600 ≥ 72.121,32 → V ≈ 7.571,2: a CLT ganha até R$ 7.571.
  assert.deepEqual(r.volta, { de: 7364, ate: 7571 });
  assert.ok(contaPj({ valor: 7571, regime: 'mei' }).bolso < r.clt.total);
  assert.ok(contaPj({ valor: 7572, regime: 'mei' }).bolso >= r.clt.total);
  // A frase vale para todo valor: abaixo do equilíbrio e dentro da faixa de volta, o PJ não alcança a CLT;
  // entre o equilíbrio e o teto do MEI e acima da faixa, alcança.
  const alcanca = (v) => contaPj({ valor: v, regime: 'mei' }).bolso >= r.clt.total;
  for (let v = 500; v < 9000; v += 7) {
    const esperado = (v >= 6651 && v <= 7363) || v >= 7572;
    assert.equal(alcanca(v), esperado, `R$ ${v}`);
  }
  // Diferença de centavos é empate.
  assert.equal(compararCltPj({ clt: 6000, pj: 6651, regime: 'mei' }).vencedor, 'empate');
});

test('custos do trabalho saem do bolso do PJ, à parte do contador', () => {
  // MEI, R$ 5.000 × 11 = 55.000; DAS 1.032,60; custos 420 × 12 = 5.040; contador 0
  //   bolso: 55.000 − 1.032,60 − 5.040 = R$ 48.927,40
  const pj = contaPj({ valor: 5000, regime: 'mei', custos: 420 });
  assert.equal(pj.custos, 5040);
  assert.equal(pj.contador, 0);
  assert.equal(pj.bolso, 48927.4);
  assert.equal(pj.partes.custos, 5040);
});

test('proposta que cabe no MEI: a conta como MEI vai junto (CLT de R$ 3.000 x PJ de R$ 3.800)', () => {
  // CLT, R$ 3.000: INSS R$ 248,60 (ver impostos.test.mjs); IR 0 (até R$ 5.000 em 2026). Líquido R$ 2.751,40
  //   Férias R$ 4.000: INSS 121,575 + 115,3656 + 1.097,16 × 12% = 131,6592 → R$ 368,60; IR 0. Líquido R$ 3.631,40
  //   13º: líquido R$ 2.751,40. No bolso: 11 × 2.751,40 + 3.631,40 + 2.751,40 = R$ 36.648,20
  //   FGTS: 8% × (33.000 + 4.000 + 3.000) = R$ 3.200. Total R$ 39.848,20
  // PJ no Simples (padrão), R$ 3.800 × 11 = 41.800: DAS 6% = 2.508; pró-labore R$ 1.621 (mínimo),
  //   INSS 178,31 × 12 = 2.139,72; IR 0; contador 3.600. Bolso 41.800 − 2.508 − 2.139,72 − 3.600 = R$ 33.552,28
  //   A CLT ganha por 39.848,20 − 33.552,28 = R$ 6.295,92
  // Como MEI: 41.800 − 86,05 × 12 = 41.800 − 1.032,60 = R$ 40.767,40. O PJ ganha por R$ 919,20
  const r = compararCltPj({ clt: 3000, pj: 3800 });
  assert.equal(r.clt.total, 39848.2);
  assert.equal(r.pj.bolso, 33552.28);
  assert.equal(r.diferenca, -6295.92);
  assert.equal(r.comoMei.bolso, 40767.4);
  assert.equal(r.comoMei.diferenca, 919.2);
  assert.equal(r.comoMei.vencedor, 'pj');
  // Não cabe no MEI (R$ 9.000 × 11 = 99.000) ou MEI já escolhido: nada vai junto.
  assert.equal(compararCltPj({ clt: 6500, pj: 9000 }).comoMei, null);
  assert.equal(compararCltPj({ clt: 3000, pj: 3800, regime: 'mei' }).comoMei, null);
});

test('MEI: o DAS vai inteiro nas barras, com o INSS dentro (R$ 86,05 × 12)', () => {
  const pj = contaPj({ valor: 3800, regime: 'mei' });
  assert.equal(pj.das, 1032.6);
  assert.equal(pj.partes.ir, 1032.6);
  assert.equal(pj.partes.inss, 0);
});

test('IR do 13º com irrf13: R$ 5.000 não paga, R$ 6.000 paga como no mês', () => {
  // 13º de R$ 5.000: redução total de 2026 medida no 13º bruto → IR R$ 0 (antes saíam R$ 23,78).
  const a = contaClt({ salario: 5000 });
  assert.equal(a.decimo.ir, 0);
  assert.equal(a.decimo.liquido, 4498.49);
  // 13º de R$ 6.000: deduções legais (INSS 641,51 > 607,20 do simplificado), base 5.358,49, tabela 564,85, redução 179,75 → R$ 385,10.
  assert.equal(contaClt({ salario: 6000 }).decimo.ir, 385.1);
});
