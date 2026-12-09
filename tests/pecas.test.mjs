// Testes das peças comuns que não dependem da página: formatação, leitura de valores, máscara e fragmento da URL.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatarReal, formatarPorcentagem, lerReal, arredondar } from '../js/dinheiro.js';
import { mascararTexto } from '../js/campo-dinheiro.js';
import { montarFragmento, lerFragmento } from '../js/estado-url.js';

test('formatarReal', () => {
  assert.equal(formatarReal(1234.5), 'R$ 1.234,50');
  assert.equal(formatarReal(1234.5, { centavos: false }), 'R$ 1.235');
  assert.equal(formatarReal(1234.5, { simbolo: false }), '1.234,50');
  assert.equal(formatarReal(0), 'R$ 0,00');
  assert.equal(formatarReal(-50), '-R$ 50,00');
  assert.equal(formatarReal(NaN), 'R$ –');
});

test('formatarPorcentagem', () => {
  assert.equal(formatarPorcentagem(0.075), '7,5%');
  assert.equal(formatarPorcentagem(0.1234, { casas: 2 }), '12,34%');
  assert.equal(formatarPorcentagem(0.28), '28%');
  assert.equal(formatarPorcentagem(0.28, { casas: 1, minimo: 1 }), '28,0%');
});

test('lerReal', () => {
  assert.equal(lerReal('R$ 1.234,56'), 1234.56);
  assert.equal(lerReal('1234,5'), 1234.5);
  assert.equal(lerReal('1.234'), 1234);
  assert.equal(lerReal('1.234.567'), 1234567);
  assert.equal(lerReal('1234.56'), 1234.56);
  assert.equal(lerReal('1,234.56'), 1234.56);
  assert.equal(lerReal('5.000,'), 5000);
  assert.equal(lerReal(''), null);
  assert.equal(lerReal('abc'), null);
  assert.equal(lerReal(null), null);
});

test('arredondar', () => {
  assert.equal(arredondar(1.005), 1.01);
  assert.equal(arredondar(0.1 + 0.2), 0.3);
});

test('mascararTexto', () => {
  assert.equal(mascararTexto('5000'), '5.000');
  assert.equal(mascararTexto('1234567'), '1.234.567');
  assert.equal(mascararTexto('1234,5'), '1.234,5');
  assert.equal(mascararTexto('1234,567'), '1.234,56');
  assert.equal(mascararTexto(',5'), '0,5');
  assert.equal(mascararTexto('007'), '7');
  assert.equal(mascararTexto('5.0000'), '50.000');
  assert.equal(mascararTexto('12,5', { centavos: false }), '12');
  assert.equal(mascararTexto(''), '');
});

test('fragmento da URL', () => {
  assert.equal(montarFragmento({ salario: 5000.5, dependentes: 1, vr: 'sim', vazio: null, nada: '' }), 'salario=5000.5&dependentes=1&vr=sim');
  assert.equal(montarFragmento({}), '');
  assert.deepEqual(lerFragmento('#salario=5000&vr=sim'), { salario: '5000', vr: 'sim' });
  assert.deepEqual(lerFragmento('#salario=5000&dep=x', { salario: 'numero', dep: 'numero', vr: 'booleano', nome: 'texto' }), {
    salario: 5000,
    dep: null,
    vr: null,
    nome: null,
  });
  assert.deepEqual(lerFragmento('vr=sim', { vr: 'booleano' }), { vr: true });
  assert.deepEqual(lerFragmento('', { a: 'numero' }), { a: null });
});
