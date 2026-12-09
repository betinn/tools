// Página central (index.html), 404, sitemap e robots: o que o Google lê e o que não pode desencontrar.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SALARIO_MINIMO, TETO_INSS, CONFERIDO_EM_TEXTO } from '../js/fiscal-2026.js';
import { formatarReal } from '../js/dinheiro.js';

const ler = (caminho) => readFileSync(new URL(`../${caminho}`, import.meta.url), 'utf8');
const inicio = ler('index.html');
const semTags = (html) => html.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const jsonLd = (html) => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));

const ORDEM = ['salario-liquido', 'rescisao', 'clt-x-pj', 'mei', 'tabelas-2026'];
// O nome diz o que a ferramenta é (nunca uma pergunta) e é o mesmo em todo lugar: menu, 404, ItemList e "Veja também".
const NOMES = {
  'salario-liquido': ['Salário líquido', 'Quanto sobra do salário CLT depois do INSS e do IR'],
  rescisao: ['Rescisão e 13º', 'Quanto você recebe ao sair do emprego e no 13º'],
  'clt-x-pj': ['CLT x PJ', 'Qual paga mais: carteira assinada ou PJ'],
  mei: ['MEI: DAS e limite', 'Valor do boleto do mês e quanto falta para o limite'],
  'tabelas-2026': ['Tabelas INSS e IR 2026', 'Faixas e valores oficiais de 2026, com fonte'],
};
const url = (nome) => `https://tools.rascunhos.app/${nome}/`;
const menuDe = (html) => [...html.matchAll(/<a class="menu-item[^"]*" href="\/([a-z0-9-]+)\/">/g)].map((m) => m[1]);

test('inicial e 404: o menu tem as páginas nesta ordem, cada calculadora com ícone, o nome e a linha de apoio', () => {
  for (const html of [inicio, ler('404.html')]) {
    assert.deepEqual(menuDe(html), ORDEM);
    const nomes = [...html.matchAll(/<span class="menu-nome">([^<]+)<\/span>\s*<span class="menu-frase">([^<]+)<\/span>/g)].map((m) => [m[1], m[2]]);
    assert.deepEqual(nomes, ORDEM.map((n) => NOMES[n]));
    for (const nome of ORDEM.slice(0, -1)) {
      const i = html.indexOf(`<!-- ferramenta: ${nome} -->`);
      const f = html.indexOf(`<!-- /ferramenta: ${nome} -->`);
      assert.ok(i > 0 && f > i, `bloco ${nome}`);
      const bloco = html.slice(i, f);
      assert.match(bloco, new RegExp(`<li class="ferramenta-${nome}">`));
      assert.match(bloco, /<svg class="menu-icone"[^>]*aria-hidden="true"/);
    }
  }
});

test('menu, sitemap e ItemList: as mesmas páginas, nos dois sentidos', () => {
  const noSitemap = [...ler('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]).filter((u) => u !== 'https://tools.rascunhos.app/');
  const [ld] = jsonLd(inicio);
  const lista = ld['@graph'].find((n) => n['@type'] === 'ItemList').itemListElement;
  lista.forEach((item, i) => assert.equal(item.position, i + 1));
  assert.deepEqual(lista.map((i) => i.url), ORDEM.map(url), 'ItemList na ordem do menu');
  assert.deepEqual(lista.map((i) => i.name), ORDEM.map((n) => NOMES[n][0]), 'ItemList com os nomes do menu');
  assert.deepEqual([...noSitemap].sort(), ORDEM.map(url).sort(), 'sitemap = menu');
});

test('inicial: um menu, sem perguntas, campos, FAQ nem estilo inline (CSP)', () => {
  const [ld] = jsonLd(inicio);
  assert.deepEqual(ld['@graph'].map((n) => n['@type']), ['WebSite', 'ItemList']);
  const corpo = inicio.slice(inicio.indexOf('<body>'));
  assert.doesNotMatch(semTags(corpo), /\?/, 'nenhuma pergunta à pessoa');
  assert.doesNotMatch(corpo, /<(input|details|form|textarea|select)[\s>]/);
  for (const html of [inicio, ler('404.html')]) {
    assert.doesNotMatch(html, /\sstyle=|<style[\s>]/, 'a CSP barra estilo inline');
    for (const [tag] of html.matchAll(/<script(?![^>]*\ssrc=)[^>]*>/g)) assert.equal(tag, '<script type="application/ld+json">');
  }
  assert.ok(inicio.includes(CONFERIDO_EM_TEXTO), 'rodapé com a data da conferência');
});

test('inicial: SEO básico', () => {
  assert.match(inicio, /<link rel="canonical" href="https:\/\/tools\.rascunhos\.app\/">/);
  assert.equal((inicio.match(/<h1[\s>]/g) || []).length, 1);
  const titulo = inicio.match(/<title>([^<]+)<\/title>/)[1];
  assert.ok(titulo.length <= 65, `title com ${titulo.length} caracteres`);
  const descricao = inicio.match(/<meta name="description" content="([^"]+)"/)[1];
  assert.ok(descricao.length >= 70 && descricao.length <= 155, `description com ${descricao.length}`);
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

test('tabelas 2026: os números vêm de js/fiscal-2026.js, com fonte e JSON-LD', async () => {
  const html = ler('tabelas-2026/index.html');
  const texto = semTags(html);
  const { INSS_EMPREGADO, IRRF: ir, SIMPLES, MEI: mei } = await import('../js/fiscal-2026.js');
  const { inssEmpregado } = await import('../js/impostos.js');
  for (const f of INSS_EMPREGADO) assert.ok(texto.includes(formatarReal(f.ate)), `faixa do INSS ${f.ate}`);
  for (const f of ir.faixas.filter((x) => x.deduzir)) assert.ok(texto.includes(formatarReal(f.deduzir)), `dedução do IR ${f.deduzir}`);
  for (const v of [SALARIO_MINIMO, TETO_INSS, inssEmpregado(TETO_INSS).valor, ir.dependente, ir.descontoSimplificado, ir.reducao.maximaAteIsencao, ir.reducao.fimDaReducao, ir.reducao.constante, mei.das.comercioIndustria, mei.das.servicos, mei.das.comercioServicos, mei.limiteAnual, mei.limiteMensalProporcional]) {
    assert.ok(texto.includes(formatarReal(v)), `valor ${v}`);
  }
  for (const f of [...SIMPLES.anexos.III, ...SIMPLES.anexos.V].filter((x) => x.deduzir)) assert.ok(texto.includes(formatarReal(f.deduzir)), `Simples ${f.deduzir}`);
  assert.ok(texto.includes(CONFERIDO_EM_TEXTO));
  for (const link of ['/clt-x-pj/', '/mei/', '/salario-liquido/', '/rescisao/']) assert.ok(html.includes(`href="${link}"`), link);
  const [ld] = jsonLd(html);
  const tipos = ld['@graph'].map((n) => n['@type']);
  assert.deepEqual(tipos, ['Article', 'BreadcrumbList', 'FAQPage']);
  for (const q of ld['@graph'][2].mainEntity) assert.ok(texto.includes(q.name) && texto.includes(q.acceptedAnswer.text), q.name);
  assert.match(html, /<link rel="canonical" href="https:\/\/tools\.rascunhos\.app\/tabelas-2026\/">/);
});

test('ferramentas: canonical, OG próprio, JSON-LD com WebApplication, FAQPage e BreadcrumbList, e "Veja também"', () => {
  for (const nome of ['clt-x-pj', 'mei']) {
    const html = ler(`${nome}/index.html`);
    assert.match(html, new RegExp(`<link rel="canonical" href="https://tools\.rascunhos\.app/${nome}/">`));
    assert.match(html, new RegExp(`<meta property="og:image" content="https://tools\.rascunhos\.app/img/og-${nome}\.png">`));
    readFileSync(new URL(`../img/og-${nome}.png`, import.meta.url));
    const titulo = html.match(/<title>([^<]+)<\/title>/)[1];
    assert.ok(titulo.length <= 70, `${nome}: title com ${titulo.length}`);
    const descricao = html.match(/<meta name="description" content="([^"]+)"/)[1];
    assert.ok(descricao.length <= 160, `${nome}: description com ${descricao.length}`);
    const [ld] = jsonLd(html);
    const tipos = ld['@graph'].map((n) => n['@type']);
    for (const t of ['WebApplication', 'FAQPage', 'BreadcrumbList']) assert.ok(tipos.includes(t), `${nome}: ${t}`);
    const migalha = ld['@graph'].find((n) => n['@type'] === 'BreadcrumbList').itemListElement;
    assert.equal(migalha.at(-1).item, `https://tools.rascunhos.app/${nome}/`);
    const veja = html.slice(html.indexOf('<!-- veja-tambem -->'), html.indexOf('<!-- /veja-tambem -->'));
    assert.ok(veja.length > 100, `${nome}: tem Veja também`);
    assert.doesNotMatch(veja, new RegExp(`href="/${nome}/"`), `${nome}: Veja também não aponta para si`);
    assert.match(veja, /href="\/tabelas-2026\/"/);
    assert.match(veja, /href="\/salario-liquido\/"/);
    assert.match(veja, /href="\/rescisao\/"/);
  }
});

test('tabelas 2026: cada exemplo do IR bate com a conta de js/impostos.js', async () => {
  const { inssEmpregado, irrfMensal } = await import('../js/impostos.js');
  const html = ler('tabelas-2026/index.html');
  const linhas = [...html.matchAll(/#salario=(\d+)">[^<]+<\/a><\/td>((?:<td[^>]*>[^<]*<\/td>){5})/g)];
  assert.equal(linhas.length, 5);
  for (const [, bruto, celulas] of linhas) {
    const s = Number(bruto);
    const inss = inssEmpregado(s).valor;
    const ir = irrfMensal({ rendimento: s, inss });
    const esperado = [inss, ir.impostoTabela, ir.reducao, ir.imposto, s - inss - ir.imposto].map((v) => formatarReal(v));
    const achado = [...celulas.matchAll(/<td[^>]*>([^<]*)<\/td>/g)].map((m) => m[1]);
    assert.deepEqual(achado, esperado, `exemplo de ${s}`);
  }
});

test('tabelas 2026: seguro-desemprego e rescisão vêm de js/fiscal-2026.js', async () => {
  const { SEGURO_DESEMPREGO: sd, RESCISAO: r } = await import('../js/fiscal-2026.js');
  const texto = semTags(ler('tabelas-2026/index.html')).replace(/ ([,.;:])/g, '$1');
  for (const v of [sd.faixa1Ate, sd.faixa1Ate + 0.01, sd.faixa2Ate, sd.faixa2Base, sd.teto, sd.piso]) {
    assert.ok(texto.includes(formatarReal(v)), `seguro-desemprego ${v}`);
  }
  assert.ok(texto.includes(`Média × ${String(sd.faixa1Fator).replace('.', ',')}`));
  assert.ok(texto.includes(`${sd.faixa2Fator * 100}% do que passar`));
  assert.ok(texto.includes(`do ${sd.pedirDoDia}º ao ${sd.pedirAteDia}º dia`));
  assert.ok(texto.includes(`multa de ${r.multaFgts * 100}%`));
  assert.ok(texto.includes(`multa é de ${r.multaFgtsAcordo * 100}%`) && texto.includes(`até ${r.saqueFgtsAcordo * 100}% do saldo`));
  assert.ok(texto.includes(`${r.avisoBaseDias} dias, mais ${r.avisoPorAno} por ano`) && texto.includes(`até ${r.avisoMaximoDias} dias`));
  assert.ok(texto.includes(`tem ${r.prazoPagamentoDias} dias`));
  assert.ok(texto.includes(`até ${r.primeiraParcela13.dia} de novembro`) && texto.includes(`até ${r.segundaParcela13.dia} de dezembro`));
});

test('"Veja também" de todas as páginas: os nomes e as linhas de apoio do menu, e nada do Preço de freela', () => {
  for (const pagina of ['salario-liquido', 'rescisao', 'clt-x-pj', 'mei', 'tabelas-2026']) {
    const html = ler(`${pagina}/index.html`);
    const veja = html.slice(html.indexOf('<!-- veja-tambem -->'), html.indexOf('<!-- /veja-tambem -->'));
    for (const [, alvo, nome, frase] of veja.matchAll(/href="\/([a-z0-9-]+)\/"><strong>([^<]+)<\/strong> <span>([^<]+)<\/span>/g)) {
      assert.deepEqual([nome, frase], [NOMES[alvo][0], `${NOMES[alvo][1]}.`], `${pagina} → ${alvo}`);
    }
  }
  for (const arquivo of ['index.html', '404.html', 'sitemap.xml', 'tabelas-2026/index.html', 'salario-liquido/index.html', 'rescisao/index.html', 'clt-x-pj/index.html', 'mei/index.html']) {
    assert.doesNotMatch(ler(arquivo), /preco-de-freela/, arquivo);
  }
});

test('salário líquido e rescisão: H1 diz o que a ferramenta é, e o title começa por ele', () => {
  for (const [pagina, h1] of [['salario-liquido', 'Calculadora de salário líquido 2026'], ['rescisao', 'Calculadora de rescisão e 13º 2026']]) {
    const html = ler(`${pagina}/index.html`);
    assert.match(html, new RegExp(`<h1 class="titulo" id="titulo">${h1}</h1>`));
    const titulo = html.match(/<title>([^<]+)<\/title>/)[1];
    assert.ok(titulo.startsWith(h1) && titulo.length <= 65, titulo);
    assert.match(html, new RegExp(`<meta property="og:title" content="${h1}">`));
  }
});

test('aviso de ferramenta que saiu: só com #saiu= de uma ferramenta conhecida', async () => {
  const { avisoDoFragmento } = await import('../js/aviso-saiu.js');
  assert.match(avisoDoFragmento('#saiu=preco-de-freela'), /preço de freela saiu do site/);
  assert.equal(avisoDoFragmento(''), null);
  assert.equal(avisoDoFragmento('#saiu=outra'), null);
  assert.equal(avisoDoFragmento('#saiu=constructor'), null);
  assert.match(inicio, /<div class="aviso-saiu" hidden>/);
  assert.match(inicio, /<script type="module" src="\/js\/aviso-saiu\.js"><\/script>/);
});
