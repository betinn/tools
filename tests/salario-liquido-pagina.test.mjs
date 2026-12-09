// A página /salario-liquido/ tem um pouco de texto estático com números fiscais e um FAQPage no JSON-LD.
// Estes testes garantem que os dois acompanham js/fiscal-2026.js e o texto visível.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { IRRF } from '../js/fiscal-2026.js';
import { formatarReal } from '../js/dinheiro.js';

const html = readFileSync(new URL('../salario-liquido/index.html', import.meta.url), 'utf8');

test('"Ver a conta" explica onde começa o IR e a isenção de 2026 com os números de fiscal-2026.js', () => {
  const comeco = formatarReal(IRRF.faixas[0].ate + 0.01);
  const isencao = formatarReal(IRRF.reducao.isencaoAte, { centavos: false });
  assert.ok(html.includes(`Pela tabela, o IR começa em ${comeco}; com a redução de 2026, quem ganha até ${isencao} por mês fica sem imposto.`));
});

test('as tabelas ficam na página própria, com link', () => {
  assert.ok(html.includes('<a href="/tabelas-2026/">Tabelas INSS e IR 2026</a>'));
  assert.ok(!html.includes('<table'));
});

test('sem barra presa embaixo', () => {
  assert.ok(!html.includes('barra-acao'));
});

test('cada pergunta do FAQPage aparece na página com a mesma resposta', () => {
  const ld = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const faq = ld['@graph'].find((n) => n['@type'] === 'FAQPage').mainEntity;
  assert.ok(faq.length >= 5);
  for (const q of faq) {
    assert.ok(html.includes(`<summary>${q.name}</summary>`), q.name);
    assert.ok(html.includes(`<p>${q.acceptedAnswer.text}</p>`), q.name);
  }
});
