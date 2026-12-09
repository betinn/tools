// Testes das contas de imposto (js/impostos.js) com os números de 2026 (js/fiscal-2026.js).
// Cada caso traz a conta feita à mão no comentário, para quem for conferir não precisar confiar no código.
// Rode na raiz do repositório: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  inssEmpregado,
  inssProLabore,
  irrfMensal,
  reducaoIrrf2026,
  aliquotaEfetivaSimples,
  simplesNacional,
  dasMei,
  limiteMei,
  situacaoMei,
} from '../js/impostos.js';

const perto = (real, esperado, msg) => assert.ok(Math.abs(real - esperado) < 1e-9, `${msg ?? ''} ${real} ≠ ${esperado}`);

test('INSS do empregado, faixa por faixa', () => {
  // R$ 1.621,00 (salário mínimo): 1.621,00 × 7,5% = 121,575 → R$ 121,58
  assert.equal(inssEmpregado(1621).valor, 121.58);

  // R$ 3.000,00:
  //   1.621,00 × 7,5%               = 121,5750
  //   (2.902,84 − 1.621,00) × 9%    = 1.281,84 × 0,09 = 115,3656
  //   (3.000,00 − 2.902,84) × 12%   =    97,16 × 0,12 =  11,6592
  //   total 248,5998 → R$ 248,60
  assert.equal(inssEmpregado(3000).valor, 248.6);

  // R$ 5.000,00:
  //   121,5750 + 115,3656 + (4.354,27 − 2.902,84) × 12% = 1.451,43 × 0,12 = 174,1716
  //   + (5.000,00 − 4.354,27) × 14% = 645,73 × 0,14 = 90,4022
  //   total 501,5144 → R$ 501,51 (alíquota efetiva 10,03%)
  const r = inssEmpregado(5000);
  assert.equal(r.valor, 501.51);
  assert.equal(r.faixas.length, 4);
  perto(r.aliquotaEfetiva, 501.51 / 5000);

  // Acima do teto (R$ 8.475,55) paga o máximo:
  //   121,5750 + 115,3656 + 174,1716 + (8.475,55 − 4.354,27) × 14% = 4.121,28 × 0,14 = 576,9792
  //   total 988,0914 → R$ 988,09
  assert.equal(inssEmpregado(8475.55).valor, 988.09);
  assert.equal(inssEmpregado(20000).valor, 988.09);

  assert.equal(inssEmpregado(0).valor, 0);
});

test('INSS do pró-labore: 11% até o teto', () => {
  // R$ 3.000,00 × 11% = R$ 330,00
  assert.equal(inssProLabore(3000).valor, 330);
  // R$ 10.000,00: base limitada a 8.475,55 × 11% = 932,3105 → R$ 932,31
  assert.equal(inssProLabore(10000).valor, 932.31);
});

test('redução da Lei 15.270/2025', () => {
  // Até R$ 5.000: até R$ 312,89
  assert.equal(reducaoIrrf2026(5000), 312.89);
  // R$ 6.000: 978,62 − 0,133145 × 6.000 = 978,62 − 798,87 = R$ 179,75
  assert.equal(reducaoIrrf2026(6000), 179.75);
  // R$ 7.350: 978,62 − 978,6158 = 0,0042 → R$ 0,00
  assert.equal(reducaoIrrf2026(7350), 0);
  assert.equal(reducaoIrrf2026(7350.01), 0);
});

test('IRRF: exemplos oficiais da Receita Federal (dezembro de 2025)', () => {
  // Exemplo 1 da Receita: rendimento R$ 4.500,00, desconto simplificado R$ 607,20.
  //   base 3.892,80; tabela 3.892,80 × 22,5% − 675,49 = 875,88 − 675,49 = 200,39
  //   redução até 312,89, limitada a 200,39 → imposto R$ 0,00
  const a = irrfMensal({ rendimento: 4500 });
  assert.equal(a.base, 3892.8);
  assert.equal(a.impostoTabela, 200.39);
  assert.equal(a.imposto, 0);
  assert.equal(a.usouSimplificado, true);

  // Exemplo 2 da Receita: rendimento R$ 6.000,00, desconto simplificado.
  //   base 5.392,80; tabela 5.392,80 × 27,5% − 908,73 = 1.483,02 − 908,73 = 574,29
  //   redução 978,62 − 0,133145 × 6.000 = 179,75 → imposto R$ 394,54
  const b = irrfMensal({ rendimento: 6000 });
  assert.equal(b.base, 5392.8);
  assert.equal(b.impostoTabela, 574.29);
  assert.equal(b.reducao, 179.75);
  assert.equal(b.imposto, 394.54);
});

test('IRRF de salário CLT, feito à mão', () => {
  // Salário R$ 5.000,00: INSS 501,51 (menor que 607,20, então vale o simplificado).
  //   base 5.000 − 607,20 = 4.392,80; tabela 4.392,80 × 22,5% − 675,49 = 988,38 − 675,49 = 312,89
  //   redução 312,89 → imposto R$ 0,00 (a lei zera o imposto até R$ 5.000)
  const a = irrfMensal({ rendimento: 5000, inss: inssEmpregado(5000).valor });
  assert.equal(a.usouSimplificado, true);
  assert.equal(a.impostoTabela, 312.89);
  assert.equal(a.imposto, 0);

  // Salário R$ 7.100,00, 1 dependente:
  //   INSS: 121,5750 + 115,3656 + 174,1716 + (7.100 − 4.354,27) × 14% = 2.745,73 × 0,14 = 384,4022
  //         total 795,5144 → 795,51
  //   deduções legais 795,51 + 189,59 = 985,10 (maior que 607,20: usa as legais)
  //   base 7.100 − 985,10 = 6.114,90; tabela 6.114,90 × 27,5% − 908,73 = 1.681,5975 − 908,73 = 772,8675 → 772,87
  //   redução 978,62 − 0,133145 × 7.100 = 978,62 − 945,3295 = 33,2905 → 33,29
  //   imposto 772,87 − 33,29 = R$ 739,58
  const inss = inssEmpregado(7100).valor;
  assert.equal(inss, 795.51);
  const b = irrfMensal({ rendimento: 7100, inss, dependentes: 1 });
  assert.equal(b.usouSimplificado, false);
  assert.equal(b.deducao, 985.1);
  assert.equal(b.base, 6114.9);
  assert.equal(b.impostoTabela, 772.87);
  assert.equal(b.reducao, 33.29);
  assert.equal(b.imposto, 739.58);

  // Salário R$ 8.000,00: sem redução (acima de R$ 7.350).
  //   INSS 121,5750 + 115,3656 + 174,1716 + 3.645,73 × 14% (510,4022) = 921,5144 → 921,51
  //   base 8.000 − 921,51 = 7.078,49; 7.078,49 × 27,5% − 908,73 = 1.946,58475 − 908,73 = 1.037,85475 → R$ 1.037,85
  const c = irrfMensal({ rendimento: 8000, inss: inssEmpregado(8000).valor });
  assert.equal(c.reducao, 0);
  assert.equal(c.imposto, 1037.85);

  // Até R$ 2.428,80 de base: isento pela própria tabela.
  assert.equal(irrfMensal({ rendimento: 2000 }).imposto, 0);
});

test('IRRF: deduções forçadas', () => {
  // Rendimento R$ 6.000 com deduções legais de R$ 100 (forçadas):
  //   base 5.900; tabela 5.900 × 27,5% − 908,73 = 1.622,50 − 908,73 = 713,77; redução 179,75 → R$ 534,02
  const r = irrfMensal({ rendimento: 6000, inss: 100, deducao: 'legal' });
  assert.equal(r.base, 5900);
  assert.equal(r.imposto, 534.02);
});

test('Simples Nacional: alíquota efetiva nos anexos III e V', () => {
  // Anexo III, RBT12 R$ 120.000 (1ª faixa): 6% sem parcela a deduzir → 6%
  perto(aliquotaEfetivaSimples(120000, 'III').aliquotaEfetiva, 0.06);
  // Anexo III, RBT12 R$ 300.000 (2ª faixa): (300.000 × 11,2% − 9.360) ÷ 300.000 = (33.600 − 9.360) ÷ 300.000 = 8,08%
  const iii = aliquotaEfetivaSimples(300000, 'III');
  assert.equal(iii.faixa, 2);
  perto(iii.aliquotaEfetiva, 0.0808);
  // Anexo V, RBT12 R$ 300.000: (300.000 × 18% − 4.500) ÷ 300.000 = 49.500 ÷ 300.000 = 16,5%
  perto(aliquotaEfetivaSimples(300000, 'V').aliquotaEfetiva, 0.165);
  // Anexo III, RBT12 R$ 1.000.000 (4ª faixa): (160.000 − 35.640) ÷ 1.000.000 = 12,436%
  perto(aliquotaEfetivaSimples(1000000, 'III').aliquotaEfetiva, 0.12436);
  // Exatamente no fim da 1ª faixa, ainda 1ª faixa.
  assert.equal(aliquotaEfetivaSimples(180000, 'V').faixa, 1);
  // Acima de R$ 4,8 milhões: fora do Simples.
  assert.equal(aliquotaEfetivaSimples(5000000, 'III'), null);
});

test('Simples Nacional: fator R escolhe o anexo', () => {
  // Folha R$ 90.000 ÷ receita R$ 300.000 = 30% (≥ 28%) → Anexo III, 8,08%
  const a = simplesNacional({ rbt12: 300000, folha12: 90000 });
  assert.equal(a.anexo, 'III');
  perto(a.fatorR, 0.3);
  perto(a.aliquotaEfetiva, 0.0808);
  // Folha R$ 60.000 ÷ R$ 300.000 = 20% → Anexo V, 16,5%
  assert.equal(simplesNacional({ rbt12: 300000, folha12: 60000 }).anexo, 'V');
  // Exatamente 28%: R$ 84.000 ÷ R$ 300.000 → Anexo III
  assert.equal(simplesNacional({ rbt12: 300000, folha12: 84000 }).anexo, 'III');
});

test('MEI: DAS, limite proporcional e tolerância de 20%', () => {
  // DAS 2026: INSS 5% de 1.621,00 = 81,05; + ICMS 1,00; + ISS 5,00
  assert.equal(dasMei('comercio'), 82.05);
  assert.equal(dasMei('servicos'), 86.05);
  assert.equal(dasMei('ambos'), 87.05);
  assert.throws(() => dasMei('outra'));

  assert.equal(limiteMei(), 81000);
  // Abriu em julho: julho a dezembro = 6 meses × 6.750 = R$ 40.500
  assert.equal(limiteMei({ mesAbertura: 7 }), 40500);
  // Abriu em janeiro: 12 × 6.750 = R$ 81.000
  assert.equal(limiteMei({ mesAbertura: 1 }), 81000);

  // R$ 81.000 + 20% = R$ 97.200
  assert.equal(situacaoMei({ faturamento: 81000 }).situacao, 'dentro');
  const a = situacaoMei({ faturamento: 90000 });
  assert.equal(a.situacao, 'ate-20');
  assert.equal(a.excesso, 9000);
  assert.equal(a.comTolerancia, 97200);
  assert.equal(situacaoMei({ faturamento: 97200 }).situacao, 'ate-20');
  assert.equal(situacaoMei({ faturamento: 97200.01 }).situacao, 'acima-20');
  // Abriu em julho (limite 40.500, com tolerância 48.600): R$ 50.000 passa de 20%
  assert.equal(situacaoMei({ faturamento: 50000, mesAbertura: 7 }).situacao, 'acima-20');
});

test('redução de 2026 com meio centavo exato arredonda para cima (R$ 7.000)', () => {
  // 978,62 − 0,133145 × 7.000 = 978,62 − 932,015 = 46,605 → R$ 46,61 (meio centavo para cima, como em
  // arredondar). Em ponto flutuante a conta dá 46,60499999999998; antes saía R$ 46,60.
  assert.equal(reducaoIrrf2026(7000), 46.61);
});
