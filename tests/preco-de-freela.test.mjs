// Testes das contas de /preco-de-freela/ (preco-de-freela/conta.js).
// Cada caso traz a conta feita à mão no comentário. Padrões usados (PADRAO em conta.js):
//   8 h por dia, 5 dias por semana, 20 dias úteis de férias, 10 feriados, 5 dias de doença,
//   30% do tempo sem cobrança; custos R$ 170 + R$ 150 + R$ 100 + R$ 0 = R$ 420; contador R$ 300 (fora do MEI).
// Rode na raiz do repositório: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  calcularPreco,
  horasDoAno,
  impostoSimples,
  orcarProjeto,
  converterMoeda,
  cltEquivalente,
  anoClt,
  liquidoMesClt,
  rotuloImposto,
  arredondarPreco,
  lerNumero,
  PADRAO,
} from '../preco-de-freela/conta.js';
import { MEI } from '../js/fiscal-2026.js';

const perto = (real, esperado, tolerancia = 1e-6) =>
  assert.ok(Math.abs(real - esperado) <= tolerancia, `${real} ≠ ${esperado}`);

test('horas do ano com os padrões', () => {
  // 52 semanas × 5 dias = 260 dias úteis; × 8 h = 2.080 h
  // folga: 20 + 10 + 5 = 35 dias = 280 h; trabalhadas: 225 dias = 1.800 h
  // sem cobrança: 30% de 1.800 = 540 h; faturáveis: 1.800 − 540 = 1.260 h
  const h = horasDoAno(PADRAO);
  assert.equal(h.diasUteis, 260);
  assert.equal(h.total, 2080);
  assert.equal(h.folga, 280);
  assert.equal(h.trabalhadas, 1800);
  perto(h.naoFaturaveis, 540);
  perto(h.faturaveis, 1260);
});

test('exemplo 1 (à mão): quer sobrar R$ 6.000, cabe no MEI', () => {
  // Faturamento = 6.000 + 420 de custos + 86,05 de DAS do MEI (serviços) = R$ 6.506,05 por mês
  // No ano: 6.506,05 × 12 = R$ 78.072,60, abaixo do limite de R$ 81.000: fica MEI, sem contador.
  // Hora: 78.072,60 ÷ 1.260 h = R$ 61,9624 → R$ 61,96. Dia de 8 h: 61,9624 × 8 = R$ 495,70.
  // A conta ingênua seria 6.000 ÷ 160 = R$ 37,50.
  const r = calcularPreco({ liquido: 6000 });
  assert.equal(r.regime.tipo, 'mei');
  assert.equal(r.contador, 0);
  assert.equal(r.faturamentoMes, 6506.05);
  assert.equal(r.faturamentoAno, 78072.6);
  assert.equal(r.hora, 61.96);
  assert.equal(r.dia, 495.7);
  assert.equal(r.horaIngenua, 37.5);
  assert.equal(r.horasMesIngenuo, 160);
  // Com 6 h por dia, a conta ingênua divide por 6 × 5 × 4 = 120 h: 6.000 ÷ 120 = R$ 50.
  assert.equal(calcularPreco({ liquido: 6000, horasDia: 6 }).horaIngenua, 50);
  assert.equal(r.sobra, 6000);
});

test('exemplo 2 (à mão): quer sobrar R$ 12.918, microempresa no Simples, anexo III', () => {
  // Conta feita para frente, com faturamento de R$ 15.000 por mês (R$ 180.000 em 12 meses):
  //   Anexo III, 1ª faixa (até R$ 180.000): 6% → DAS = 15.000 × 6% = R$ 900
  //   Pró-labore de 28% (fator R): 15.000 × 28% = R$ 4.200 → INSS 11% = R$ 462
  //   IR do pró-labore: rendimento de R$ 4.200 ≤ R$ 5.000, zerado pela redução de 2026 → R$ 0
  //   Sobra: 15.000 − 900 − 462 − 0 − 300 (contador) − 420 (custos) = R$ 12.918
  // Pelo anexo V seria pior: 15,5% = R$ 2.325 de DAS, mais 11% de um salário mínimo (R$ 1.621) = R$ 178,31:
  //   15.000 − 2.325 − 178,31 − 720 = R$ 11.776,69. Então a conta escolhe o anexo III.
  // No MEI precisaria faturar 12.918 + 420 + 86,05 = 13.424,05/mês = R$ 161.088,60/ano: não cabe.
  // Hora: 180.000 ÷ 1.260 h = R$ 142,857 → R$ 142,86.
  const r = calcularPreco({ liquido: 12918 });
  assert.equal(r.meiCabe, false);
  assert.equal(r.regime.tipo, 'simples');
  assert.equal(r.regime.anexo, 'III');
  assert.equal(r.faturamentoMes, 15000);
  assert.equal(r.regime.das, 900);
  assert.equal(r.regime.proLabore, 4200);
  assert.equal(r.regime.inss, 462);
  assert.equal(r.regime.irrf, 0);
  assert.equal(r.contador, 300);
  assert.equal(r.hora, 142.86);

  const v = impostoSimples(15000, 'V');
  assert.equal(v.das, 2325);
  assert.equal(v.inss, 178.31);
});

test('o faturamento achado é o menor que deixa a sobra pedida', () => {
  for (const liquido of [1500, 4800, 6300, 9000, 20000, 45000]) {
    const r = calcularPreco({ liquido });
    assert.ok(r.sobra >= liquido - 1e-9, `${liquido}: sobra ${r.sobra}`);
    assert.ok(r.sobra - liquido < 0.02, `${liquido}: sobra ${r.sobra} passou demais`);
  }
});

test('regime: MEI forçado mesmo acima do limite, Simples forçado mesmo cabendo no MEI', () => {
  const mei = calcularPreco({ liquido: 12918, regime: 'mei' });
  assert.equal(mei.regime.tipo, 'mei');
  assert.equal(mei.regime.cabe, false);
  const simples = calcularPreco({ liquido: 6000, regime: 'simples' });
  assert.equal(simples.regime.tipo, 'simples');
  assert.equal(simples.contador, 300);
  // Logo acima do limite do MEI, a conta automática passa para o Simples.
  const limiteMes = MEI.limiteAnual / 12 - 420 - 86.05; // líquido que ainda cabe: R$ 6.243,95
  assert.equal(calcularPreco({ liquido: Math.floor(limiteMes) }).regime.tipo, 'mei');
  assert.equal(calcularPreco({ liquido: Math.ceil(limiteMes) + 1 }).regime.tipo, 'simples');
});

test('sem valor ou sem horas para cobrar', () => {
  assert.equal(calcularPreco({ liquido: null }), null);
  assert.equal(calcularPreco({ liquido: 0 }), null);
  assert.equal(calcularPreco({ liquido: 5000, ferias: 300 }).erro, 'sem-horas');
  assert.equal(calcularPreco({ liquido: 1e8 }).erro, 'teto');
});

test('orçamento de projeto (à mão)', () => {
  // Hora do exemplo 1: 78.072,60 ÷ 1.260 = 61,962381
  // 40 h + 20% = 48 h; 48 × 61,962381 = 2.974,19 → arredondado para cima de 10 em 10: R$ 2.980
  const r = calcularPreco({ liquido: 6000 });
  const p = orcarProjeto({ hora: r.horaExata, horasProjeto: 40, margem: 0.2 });
  perto(p.horasComMargem, 48);
  assert.equal(p.exato, 2974.19);
  assert.equal(p.preco, 2980);
  assert.equal(arredondarPreco(2980), 2980);
  assert.equal(arredondarPreco(2980.01), 2990);
  assert.equal(orcarProjeto({ hora: 50, horasProjeto: 0, margem: 0.2 }), null);
});

test('moeda estrangeira (à mão)', () => {
  // Hora de R$ 100, dólar a R$ 5,00, perda de 2% na remessa:
  // cada dólar chega como 5,00 × 0,98 = R$ 4,90 → 100 ÷ 4,90 = US$ 20,408
  perto(converterMoeda(100, { cotacao: 5, perda: 0.02 }), 20.408163, 1e-6);
  // Sem perda: 100 ÷ 5 = US$ 20
  perto(converterMoeda(100, { cotacao: 5, perda: 0 }), 20);
  assert.equal(converterMoeda(100, { cotacao: 0 }), null);
});

test('CLT equivalente (à mão, para R$ 6.000 por mês = R$ 72.000 no ano)', () => {
  // Salário de R$ 5.985:
  //   INSS: 121,575 + 115,3656 + 174,1716 + (5.985 − 4.354,27) × 14% = 228,3022 → R$ 639,41
  //   IR: base 5.985 − 639,41 = 5.345,59; tabela 27,5% − 908,73 = 561,307 → 561,31;
  //       redução 978,62 − 0,133145 × 5.985 = 181,747 → 181,75; imposto 561,31 − 181,75 = 379,56
  //   líquido do mês: 5.985 − 639,41 − 379,56 = 4.966,03; 11 meses = 54.626,33
  //   13º (mesma conta): 4.966,03
  //   mês de férias, 5.985 × 4/3 = 7.980: INSS 121,575 + 115,3656 + 174,1716 + (7.980 − 4.354,27) × 14%
  //       = 918,71; IR: base 7.061,29 × 27,5% − 908,73 = 1.033,12 (acima de R$ 7.350, sem redução)
  //       → líquido 7.980 − 918,71 − 1.033,12 = 6.028,17
  //   FGTS: 8% × 5.985 × (12 + 1 + 1/3) = 6.384,00
  //   total: 54.626,33 + 4.966,03 + 6.028,17 + 6.384,00 = 72.004,53 ≥ 72.000 (com R$ 5.984 não chega)
  const s = cltEquivalente(6000);
  assert.ok(anoClt(s) >= 72000);
  assert.ok(anoClt(s - 1) < 72000);
  perto(anoClt(5985), 72004.53, 0.01);
  assert.equal(s, 5985);
});

test('CLT equivalente: o mês do salário deixa menos que o freela quer, e o resto do ano completa', () => {
  // Salário de R$ 5.985 (conta à mão acima): por mês sobram 5.985 − 639,41 − 379,56 = R$ 4.966,03,
  // menos que os R$ 6.000. O 13º, o terço das férias e o FGTS fecham os R$ 72.000 do ano.
  perto(liquidoMesClt(5985), 4966.03, 0.01);
  for (const quer of [3000, 6000, 12918]) {
    const s = cltEquivalente(quer);
    assert.ok(liquidoMesClt(s) < quer, `com R$ ${quer} o mês CLT tem de dar menos`);
    assert.ok(anoClt(s) >= quer * 12);
  }
});

test('rótulo do imposto: no Simples diz que soma o INSS (e o IR) do pró-labore', () => {
  assert.equal(rotuloImposto({ tipo: 'mei' }), 'MEI');
  // F = R$ 30.000: pró-labore de 28% = R$ 8.400, acima da faixa sem IR, então tem INSS e IR.
  const s = impostoSimples(30000, 'III');
  assert.ok(s.irrf > 0);
  assert.equal(rotuloImposto(s), 'Simples (anexo III) + INSS e IR do pró-labore');
  perto(s.imposto, s.das + s.inss + s.irrf, 0.01);
  // Anexo V com pró-labore de um salário mínimo, e anexo III com R$ 4.200 (até R$ 5.000 não há IR): só INSS.
  const v = impostoSimples(15000, 'V');
  assert.equal(v.irrf, 0);
  assert.equal(rotuloImposto(v), 'Simples (anexo V) + INSS do pró-labore');
  assert.equal(rotuloImposto(impostoSimples(15000, 'III')), 'Simples (anexo III) + INSS do pró-labore');
});

test('FAQ: o JSON-LD tem as mesmas perguntas e respostas do texto da página', () => {
  const html = readFileSync(new URL('../preco-de-freela/index.html', import.meta.url), 'utf8');
  const json = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const faq = json['@graph'].find((g) => g['@type'] === 'FAQPage').mainEntity;
  const visiveis = [...html.matchAll(/<details class="faq-item">\s*<summary>([\s\S]*?)<\/summary>\s*<p>([\s\S]*?)<\/p>/g)];
  assert.equal(faq.length, visiveis.length);
  faq.forEach((q, i) => {
    assert.equal(q.name, visiveis[i][1].trim());
    assert.equal(q.acceptedAnswer.text, visiveis[i][2].trim());
  });
  // O limite do MEI citado na FAQ é o de fiscal-2026.js.
  assert.ok(html.includes(`R$ ${MEI.limiteAnual / 1000} mil por ano em 2026`));
});

test('números digitados com vírgula ou ponto', () => {
  assert.equal(lerNumero('7,5'), 7.5);
  assert.equal(lerNumero('7.5'), 7.5);
  assert.equal(lerNumero(' 12,5 '), 12.5);
  assert.equal(lerNumero('2,5'), 2.5);
  assert.equal(lerNumero('8'), 8);
  assert.equal(lerNumero('8,'), 8);
  assert.equal(lerNumero(''), null);
  assert.equal(lerNumero('abc'), null);
  assert.equal(lerNumero('1,2,3'), null);
});
