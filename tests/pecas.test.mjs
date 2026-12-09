// Testes das peças comuns que não dependem da página: formatação, leitura de valores, máscara e fragmento da URL.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatarReal, formatarPorcentagem, lerReal, arredondar } from '../js/dinheiro.js';
import { mascararTexto, normalizarDigitado, ligarCampoDinheiro } from '../js/campo-dinheiro.js';
import { montarFragmento, lerFragmento } from '../js/estado-url.js';
import { montarMensagem } from '../js/compartilhar.js';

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

test('normalizarDigitado: texto digitado antes de a máscara existir', () => {
  assert.equal(normalizarDigitado('4500'), '4.500');
  assert.equal(normalizarDigitado('45'), '45');
  assert.equal(normalizarDigitado('3.200'), '3.200'); // ponto de milhar
  assert.equal(normalizarDigitado('10.50'), '10,50'); // ponto decimal (sem o JS, não virou vírgula)
  assert.equal(normalizarDigitado('10,'), '10,'); // ainda vai digitar os centavos
  assert.equal(normalizarDigitado('52000,50', { centavos: false }), '52.000');
  assert.equal(normalizarDigitado('52.000,90', { centavos: false }), '52.000');
  assert.equal(normalizarDigitado('abc'), '');
});

test('montarMensagem: a frase do resultado e o link na linha de baixo', () => {
  const url = 'https://tools.rascunhos.app/clt-x-pj/#clt=7200&pj=11000';
  assert.equal(montarMensagem('O PJ rende R$ 7.738 a mais por ano. Veja:', url), `O PJ rende R$ 7.738 a mais por ano. Veja:
${url}`);
  assert.equal(montarMensagem('  Frase com espaço.  ', url), `Frase com espaço.
${url}`);
  assert.equal(montarMensagem('', url), url);
  assert.equal(montarMensagem(undefined, url), url);
  assert.equal(montarMensagem('Só a frase.', ''), 'Só a frase.');
});

// Um <input> de mentira, só com o que ligarCampoDinheiro usa (os testes rodam no Node, sem navegador).
class InputFalso {
  constructor(valorDoHtml = '') {
    this.defaultValue = valorDoHtml;
    this.value = valorDoHtml;
    this.atributos = new Map();
    this.ouvintes = {};
    this.selectionStart = null;
  }
  hasAttribute(n) { return this.atributos.has(n); }
  getAttribute(n) { return this.atributos.get(n) ?? null; }
  setAttribute(n, v) { this.atributos.set(n, String(v)); }
  addEventListener(tipo, f) { (this.ouvintes[tipo] ||= []).push(f); }
  setSelectionRange(a) { this.selectionStart = a; }
  digitar(texto) {
    // Como o navegador: o texto entra no fim e o evento input dispara depois.
    for (const c of texto) {
      this.value += c;
      this.selectionStart = this.value.length;
      for (const f of this.ouvintes.input || []) f({ data: c });
    }
  }
}
globalThis.document ??= { activeElement: null };
const microtarefa = () => new Promise((r) => queueMicrotask(r));

test('campo de dinheiro: o que foi digitado antes do JS não é apagado pela montagem da página', async () => {
  // A pessoa digitou "4500" antes de o JS chegar; a página liga o campo e, no mesmo passo, põe o valor
  // do link (vazio) com definir(null). Antes desta correção, o campo ficava vazio e a próxima tecla
  // começava de novo ("4500" virava "500").
  const input = new InputFalso('');
  input.value = '4500';
  const mudancas = [];
  const campo = ligarCampoDinheiro(input, { aoMudar: (v) => mudancas.push(v) });
  assert.equal(input.value, '4.500'); // ganhou a máscara
  campo.definir(null); // montagem da página: ignorado
  campo.definir(3000); // idem (valor vindo do link)
  assert.equal(input.value, '4.500');
  assert.deepEqual(mudancas, []); // a página ainda está se montando
  await microtarefa();
  assert.deepEqual(mudancas, [4500]); // logo depois, a página recebe o valor
  assert.equal(campo.valor, 4500);
  // Dali em diante, definir() volta a valer (por exemplo, um botão "R$ 3 mil").
  campo.definir(3000);
  assert.equal(input.value, '3.000');
  // E a pessoa continua digitando normalmente.
  input.digitar('5');
  assert.equal(input.value, '30.005');
  assert.deepEqual(mudancas, [4500, 30005]);
});

test('campo de dinheiro: sem nada digitado antes, definir() da montagem vale e aoMudar não dispara', async () => {
  const input = new InputFalso('');
  const mudancas = [];
  const campo = ligarCampoDinheiro(input, { aoMudar: (v) => mudancas.push(v) });
  campo.definir(7200);
  assert.equal(input.value, '7.200');
  await microtarefa();
  assert.deepEqual(mudancas, []);
  input.digitar('0');
  assert.equal(input.value, '72.000');
  assert.deepEqual(mudancas, [72000]);
});

test('campo de dinheiro: valor que veio no HTML não conta como digitado', async () => {
  const input = new InputFalso('300');
  const mudancas = [];
  const campo = ligarCampoDinheiro(input, { centavos: false, aoMudar: (v) => mudancas.push(v) });
  campo.definir(500);
  assert.equal(input.value, '500');
  await microtarefa();
  assert.deepEqual(mudancas, []);
});

test('campo de dinheiro: texto sem número digitado antes não trava o definir()', async () => {
  const input = new InputFalso('');
  input.value = 'R$';
  const campo = ligarCampoDinheiro(input, { aoMudar: () => {} });
  campo.definir(1000);
  assert.equal(input.value, '1.000');
});
