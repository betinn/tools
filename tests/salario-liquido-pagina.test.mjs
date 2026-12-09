// A página /salario-liquido/ tem texto estático (para quem busca no Google) com números fiscais e um
// FAQPage no JSON-LD. Estes testes garantem que os dois acompanham js/fiscal-2026.js e o texto visível.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { INSS_EMPREGADO, TETO_INSS, IRRF } from '../js/fiscal-2026.js';
import { formatarReal } from '../js/dinheiro.js';
import { contaLiquido } from '../salario-liquido/conta.js';

const html = readFileSync(new URL('../salario-liquido/index.html', import.meta.url), 'utf8');
const real = (v) => formatarReal(v);
const pct = (f) => `${String(+(f * 100).toFixed(4)).replace('.', ',')}%`;

test('o texto estático traz as tabelas de 2026 de fiscal-2026.js', () => {
  for (const f of INSS_EMPREGADO) {
    assert.ok(html.includes(real(f.ate)), `INSS: ${real(f.ate)}`);
    assert.ok(html.includes(pct(f.aliquota)), `INSS: ${pct(f.aliquota)}`);
  }
  assert.ok(html.includes(real(TETO_INSS)));
  for (const f of IRRF.faixas) {
    if (f.deduzir) assert.ok(html.includes(real(f.deduzir)), `IR: ${real(f.deduzir)}`);
    if (Number.isFinite(f.ate)) assert.ok(html.includes(real(f.ate)), `IR: ${real(f.ate)}`);
  }
  for (const v of [IRRF.dependente, IRRF.descontoSimplificado, IRRF.reducao.constante, IRRF.reducao.isencaoAte, IRRF.reducao.fimDaReducao]) {
    assert.ok(html.includes(real(v)) || html.includes(formatarReal(v, { centavos: false })), `IR: ${real(v)}`);
  }
  assert.ok(html.includes(String(IRRF.reducao.fator * 100).replace('.', ',')));
});

test('os exemplos do texto batem com a conta', () => {
  const r = contaLiquido({ salario: 5000 });
  assert.ok(html.includes(`= ${real(r.inss.valor)}`));
  assert.ok(html.includes(real(contaLiquido({ salario: 20000 }).inss.valor)));
  assert.ok(html.includes(real(contaLiquido({ salario: 6000 }).ir.imposto)));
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
