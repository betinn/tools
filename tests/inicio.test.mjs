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
  const noSitemap = [...ler('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]).filter((u) => !['https://tools.rascunhos.app/', 'https://tools.rascunhos.app/tabelas-2026/'].includes(u));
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
  for (const link of ['/clt-x-pj/', '/mei/', '/preco-de-freela/', '/salario-liquido/', '/rescisao/']) assert.ok(html.includes(`href="${link}"`), link);
  const [ld] = jsonLd(html);
  const tipos = ld['@graph'].map((n) => n['@type']);
  assert.deepEqual(tipos, ['Article', 'BreadcrumbList', 'FAQPage']);
  for (const q of ld['@graph'][2].mainEntity) assert.ok(texto.includes(q.name) && texto.includes(q.acceptedAnswer.text), q.name);
  assert.match(html, /<link rel="canonical" href="https:\/\/tools\.rascunhos\.app\/tabelas-2026\/">/);
});

test('ferramentas: canonical, OG próprio, JSON-LD com WebApplication, FAQPage e BreadcrumbList, e "Veja também"', () => {
  for (const nome of ['clt-x-pj', 'mei', 'preco-de-freela']) {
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

test('atalho "Chegou o 13º": vai ao modo 13º da rescisão, com e sem salário digitado', async () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /data-situacoes="[^"]*Chegou o 13º[^"]*" data-situacoes-links="Chegou o 13º=\/rescisao\/#modo=13"/);
  const { default: previa } = await import('../js/previas/rescisao.js');
  const p = previa(4000);
  assert.equal(p.situacoes['Chegou o 13º'], '/rescisao/#modo=13&s13=4000&sal=4000');
  assert.equal(p.href, '/rescisao/#sal=4000&s13=4000'); // o cartão e "Vou sair do emprego"
});
