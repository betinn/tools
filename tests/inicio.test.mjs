// Página central (index.html), 404, sitemap e robots: o que o Google lê e o que não pode desencontrar.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalizar, filtrar } from '../js/busca.js';
import { SALARIO_MINIMO, TETO_INSS, IRRF, MEI, FGTS, CONFERIDO_EM_TEXTO } from '../js/fiscal-2026.js';
import { formatarReal } from '../js/dinheiro.js';
import previaClt from '../js/previas/clt-x-pj.js';
import previaMei from '../js/previas/mei.js';
import previaFreela from '../js/previas/preco-de-freela.js';

const ler = (caminho) => readFileSync(new URL(`../${caminho}`, import.meta.url), 'utf8');
const inicio = ler('index.html');
const semTags = (html) => html.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const jsonLd = (html) => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));

test('busca: sem acento, sem maiúscula, 13º vira 13', () => {
  assert.equal(normalizar('Rescisão e 13º Salário!'), 'rescisao e 13 salario');
  const itens = ['vale mais clt ou pj 13 ferias', 'quanto custa ser mei das', 'quanto cobrar freela hora'];
  assert.deepEqual(filtrar('QUANTO cobrar', itens, (t) => t), ['quanto cobrar freela hora']);
  assert.deepEqual(filtrar('13º', itens, (t) => t), ['vale mais clt ou pj 13 ferias']);
  assert.deepEqual(filtrar('  ', itens, (t) => t), itens);
  assert.deepEqual(filtrar('xyz', itens, (t) => t), []);
});

test('inicial: um bloco de cada calculadora, e as que não estão no ar com hidden', () => {
  for (const nome of ['clt-x-pj', 'mei', 'preco-de-freela', 'rescisao', 'salario-liquido']) {
    for (const html of [inicio, ler('404.html')]) {
      const i = html.indexOf(`<!-- ferramenta: ${nome} -->`);
      const f = html.indexOf(`<!-- /ferramenta: ${nome} -->`);
      assert.ok(i > 0 && f > i, `bloco ${nome}`);
      const bloco = html.slice(i, f);
      assert.match(bloco, new RegExp(`href="/${nome}/"`));
      const escondido = /<li[^>]*\shidden[\s>]/.test(bloco);
      const noAr = !escondido;
      // Quem está no ar está no sitemap, e quem está no sitemap está no ar.
      assert.equal(ler('sitemap.xml').includes(`https://tools.rascunhos.app/${nome}/`), noAr, `sitemap e ${nome}`);
    }
  }
});

test('inicial: JSON-LD válido, com a lista das calculadoras no ar e as perguntas visíveis', () => {
  const [ld] = jsonLd(inicio);
  assert.equal(ld['@context'], 'https://schema.org');
  const tipo = (t) => ld['@graph'].find((n) => n['@type'] === t);
  assert.ok(tipo('WebSite'));
  const urls = tipo('ItemList').itemListElement.map((i) => i.url);
  const noSitemap = [...ler('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]).filter((u) => u !== 'https://tools.rascunhos.app/');
  assert.deepEqual(urls.sort(), noSitemap.sort());
  tipo('ItemList').itemListElement.forEach((item, i) => assert.equal(item.position, i + 1));
  const visivel = semTags(inicio);
  for (const q of tipo('FAQPage').mainEntity) {
    assert.ok(visivel.includes(q.name), `pergunta visível: ${q.name}`);
    assert.ok(visivel.includes(q.acceptedAnswer.text), `resposta visível: ${q.name}`);
  }
});

test('inicial: os números de 2026 batem com js/fiscal-2026.js', () => {
  const numero = (nome) => inicio.match(new RegExp(`data-numero="${nome}">([^<]+)<`))[1];
  assert.equal(numero('salario-minimo'), formatarReal(SALARIO_MINIMO));
  assert.equal(numero('teto-inss'), formatarReal(TETO_INSS));
  assert.equal(numero('isencao-ir'), `até ${formatarReal(IRRF.reducao.isencaoAte)}`);
  assert.equal(numero('das-mei'), `${formatarReal(MEI.das.comercioIndustria)} a ${formatarReal(MEI.das.comercioServicos)}`);
  assert.equal(numero('limite-mei'), formatarReal(MEI.limiteAnual));
  assert.equal(numero('fgts'), `${FGTS * 100}% do salário`);
  assert.ok(inicio.includes(CONFERIDO_EM_TEXTO));
});

test('inicial: SEO básico', () => {
  assert.match(inicio, /<link rel="canonical" href="https:\/\/tools\.rascunhos\.app\/">/);
  assert.equal((inicio.match(/<h1[\s>]/g) || []).length, 1);
  const titulo = inicio.match(/<title>([^<]+)<\/title>/)[1];
  assert.ok(titulo.length <= 70, `title com ${titulo.length} caracteres`);
  const descricao = inicio.match(/<meta name="description" content="([^"]+)"/)[1];
  assert.ok(descricao.length >= 70 && descricao.length <= 170, `description com ${descricao.length}`);
  assert.doesNotMatch(inicio, /noindex/);
  assert.match(ler('404.html'), /noindex/);
});

test('sitemap e robots', () => {
  const sitemap = ler('sitemap.xml');
  assert.match(sitemap, /^<\?xml version="1.0" encoding="UTF-8"\?>\r?\n<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/);
  const urls = [...sitemap.matchAll(/<url><loc>(https:\/\/tools\.rascunhos\.app\/[a-z0-9-/]*)<\/loc><lastmod>(\d{4}-\d{2}-\d{2})<\/lastmod><\/url>/g)];
  assert.equal(urls.length, (sitemap.match(/<url>/g) || []).length, 'toda <url> tem loc e lastmod');
  for (const [, loc] of urls) assert.ok(loc.endsWith('/'), loc);
  assert.match(ler('robots.txt'), /^Sitemap: https:\/\/tools\.rascunhos\.app\/sitemap\.xml$/m);
  assert.doesNotMatch(ler('robots.txt'), /Disallow: \/\s*$/m);
});

test('prévias: número, frase e link preenchido', () => {
  // CLT de R$ 5.000: peça como PJ o que empata o ano da CLT mais 10%, arredondado para cima de 50 em 50.
  const clt = previaClt(5000);
  assert.equal(clt.href, `/clt-x-pj/#clt=5000&pj=${clt.valor}`);
  assert.ok(clt.valor > 5000 && clt.valor % 50 === 0);
  // Freela: R$ 5.000 por mês líquido dá uma hora entre R$ 40 e R$ 80 com os padrões.
  const freela = previaFreela(5000);
  assert.equal(freela.href, '/preco-de-freela/#liquido=5000');
  assert.ok(freela.valor > 40 && freela.valor < 80);
  // MEI: R$ 6.750 por mês é exatamente o limite (R$ 81.000 ÷ 12).
  assert.equal(previaMei(6750).valor, 1);
  assert.equal(previaMei(6750).formato, 'porcentagem');
  assert.equal(previaMei(7000).valor, 84000);
  assert.equal(previaMei(7000).href, '/mei/#ab=-1&m=7000');
});
