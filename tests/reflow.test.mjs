// Letra grande e zoom (WCAG 1.4.10): as regras do CSS que não podem se desencontrar.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ler = (caminho) => readFileSync(new URL(`../${caminho}`, import.meta.url), 'utf8');
const base = ler('css/base.css');
const BARRA_SOLTA = '@media (max-height: 37.5em), (max-width: 19em)';

test('a barra deixa de ser presa com letra grande ou tela baixa', () => {
  const i = base.indexOf(BARRA_SOLTA);
  assert.ok(i > 0, 'base.css tem a condição da barra solta');
  assert.match(base.slice(i, i + 120), /\.barra-acao\s*\{\s*position:\s*static;/);
});

test('a folga da barra presa só vale quando a barra está presa (condição complementar)', () => {
  const [, altura, largura] = base.match(/@media \(max-width: 899px\) and \(min-height: ([\d.]+)em\) and \(min-width: ([\d.]+)em\)/) ?? [];
  assert.ok(altura && largura, 'base.css tem a media query da folga');
  // Um pixel (1/16 em) acima dos limites da barra solta: nenhum tamanho de tela fica sem uma das duas.
  assert.equal(Number(altura), 37.5 + 1 / 16);
  assert.equal(Number(largura), 19 + 1 / 16);
});

test('ferramenta que repete a condição da barra solta usa a mesma do base.css', () => {
  for (const css of ['clt-x-pj/clt-x-pj.css', 'mei/mei.css', 'preco-de-freela/preco-de-freela.css']) {
    for (const [condicao] of ler(css).matchAll(/@media \(max-height: [^{]+/g)) {
      assert.equal(condicao.trim(), BARRA_SOLTA, css);
    }
  }
});

test('peças da base que encolhem com a tela', () => {
  assert.match(base, /fieldset\s*\{\s*min-inline-size:\s*0;/);
  // O campo de dinheiro não pede largura própria, mas deixa espaço para "30.000" inteiro.
  assert.match(base, /\.campo-caixa input,\s*\.campo-caixa select\s*\{[^}]*width:\s*0;[^}]*min-width:\s*6ch;/);
  // A marca do topo pode quebrar entre "ferramentas" e "do rascunhos".
  const marca = base.match(/\.topo-marca\s*\{([^}]*)\}/)[1];
  assert.doesNotMatch(marca, /white-space:\s*nowrap/);
  assert.match(marca, /flex-wrap:\s*wrap/);
});
