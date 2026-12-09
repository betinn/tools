// estado-url.js na página: âncoras (#resultado, #conteudo) não tiram os números do endereço nem zeram a conta.
// Roda com um window/document/location/history de mentira, montados antes de importar o módulo.
import { test } from 'node:test';
import assert from 'node:assert/strict';

class Alvo {
  constructor(id, { focavel = false } = {}) {
    this.id = id;
    this.focavel = focavel;
    this.atributos = new Map();
    this.ouvintes = {};
    this.rolagens = [];
    this.focos = [];
    this.parentElement = null;
  }
  matches() {
    return this.focavel || this.atributos.has('tabindex');
  }
  setAttribute(nome, valor) {
    this.atributos.set(nome, String(valor));
  }
  removeAttribute(nome) {
    this.atributos.delete(nome);
  }
  hasAttribute(nome) {
    return this.atributos.has(nome);
  }
  addEventListener(tipo, funcao) {
    (this.ouvintes[tipo] ??= []).push(funcao);
  }
  scrollIntoView(opcoes) {
    this.rolagens.push(opcoes);
  }
  focus(opcoes) {
    this.focos.push(opcoes);
  }
}

class Link {
  constructor(href, atributos = {}) {
    this.href = href;
    this.atributos = atributos;
  }
  closest(seletor) {
    return seletor === 'a[href^="#"]' && this.href.startsWith('#') ? this : null;
  }
  getAttribute(nome) {
    return nome === 'href' ? this.href : (this.atributos[nome] ?? null);
  }
  hasAttribute(nome) {
    return nome in this.atributos;
  }
}

const ouvintesJanela = {};
const ouvintesDocumento = {};
const alvos = new Map();
let menosMovimento = false;
const rolagensTopo = [];
const trocas = [];

const local = { pathname: '/mei/', search: '', hash: '#f=58000&ate=12' };
globalThis.location = local;
globalThis.history = {
  state: null,
  replaceState(_estado, _titulo, url) {
    trocas.push(url);
    const i = url.indexOf('#');
    local.hash = i < 0 ? '' : url.slice(i);
  },
};
globalThis.window = {
  addEventListener: (tipo, funcao) => (ouvintesJanela[tipo] ??= []).push(funcao),
  scrollTo: (opcoes) => rolagensTopo.push(opcoes),
};
globalThis.document = {
  activeElement: null,
  addEventListener: (tipo, funcao) => (ouvintesDocumento[tipo] ??= []).push(funcao),
  getElementById: (id) => alvos.get(id) ?? null,
};
globalThis.matchMedia = () => ({ matches: menosMovimento });

const { fragmentoTemEstado, idDaAncora, lerEstado, escreverEstado, aoMudarEstado } = await import('../js/estado-url.js');

/** O navegador trocou o # (âncora, endereço digitado, voltar/avançar) e avisou. */
function trocarHash(hash) {
  local.hash = hash;
  for (const funcao of ouvintesJanela.hashchange ?? []) funcao();
}

/** Clique de verdade num link: devolve o evento para ver se a navegação foi cancelada. */
function clicar(link, extra = {}) {
  const evento = { target: link, button: 0, defaultPrevented: false, ...extra };
  evento.preventDefault = () => (evento.defaultPrevented = true);
  for (const funcao of ouvintesDocumento.click ?? []) funcao(evento);
  return evento;
}

test('fragmentoTemEstado: só fragmento com "=" é estado', () => {
  assert.equal(fragmentoTemEstado('#clt=5000&pj=9000'), true);
  assert.equal(fragmentoTemEstado('clt=5000'), true);
  assert.equal(fragmentoTemEstado('#resultado'), false);
  assert.equal(fragmentoTemEstado('#'), false);
  assert.equal(fragmentoTemEstado(''), false);
  assert.equal(fragmentoTemEstado(null), false);
});

test('idDaAncora: id do alvo, ou null para link com estado e para link de fora', () => {
  assert.equal(idDaAncora('#resultado'), 'resultado');
  assert.equal(idDaAncora('#passo%202'), 'passo 2');
  assert.equal(idDaAncora('#'), '');
  assert.equal(idDaAncora('#clt=5000'), null);
  assert.equal(idDaAncora('/mei/#resultado'), null);
  assert.equal(idDaAncora(null), null);
});

test('lerEstado ignora uma âncora no endereço', () => {
  local.hash = '#resultado';
  assert.deepEqual(lerEstado({ f: 'numero' }), { f: null });
  assert.deepEqual(lerEstado(), {});
  local.hash = '#f=58000&ate=12';
  assert.deepEqual(lerEstado({ f: 'numero', ate: 'numero' }), { f: 58000, ate: 12 });
});

test('# trocado para uma âncora: os números voltam ao endereço e a conta não é refeita', () => {
  const recebidos = [];
  aoMudarEstado((estado) => recebidos.push(estado), { f: 'numero' });

  // O estado da abertura da página (no endereço antes de qualquer escrita) é o que volta.
  trocarHash('#resultado');
  assert.equal(local.hash, '#f=58000&ate=12');
  assert.deepEqual(recebidos, []);

  // Depois de uma escrita, volta o último estado escrito.
  escreverEstado({ f: 30000, ate: 12 });
  assert.equal(local.hash, '#f=30000&ate=12');
  trocarHash('#conteudo');
  assert.equal(local.hash, '#f=30000&ate=12');
  trocarHash('');
  assert.equal(local.hash, '#f=30000&ate=12');
  assert.deepEqual(recebidos, []);

  // Link com números colado na mesma aba (ou voltar/avançar entre eles): a ferramenta acompanha,
  // e é esse o estado que volta depois da próxima âncora.
  trocarHash('#f=12000');
  assert.deepEqual(recebidos, [{ f: 12000 }]);
  trocarHash('#resultado');
  assert.equal(local.hash, '#f=12000');
  assert.deepEqual(recebidos, [{ f: 12000 }]);
});

test('clique numa âncora: rola até o alvo, põe o foco nele e não troca o endereço', () => {
  const resultado = new Alvo('resultado');
  alvos.set('resultado', resultado);
  escreverEstado({ f: 58000, ate: 12 });
  const trocasAntes = trocas.length;

  menosMovimento = false;
  const evento = clicar(new Link('#resultado'));
  assert.equal(evento.defaultPrevented, true);
  assert.equal(local.hash, '#f=58000&ate=12');
  assert.equal(trocas.length, trocasAntes);
  assert.deepEqual(resultado.rolagens, [{ behavior: 'smooth', block: 'start' }]);
  assert.deepEqual(resultado.focos, [{ preventScroll: true }]);
  // Uma <section> não é focável: ganha tabindex="-1" só até o foco sair.
  assert.equal(resultado.atributos.get('tabindex'), '-1');
  resultado.ouvintes.blur[0]();
  assert.equal(resultado.atributos.has('tabindex'), false);

  // Com prefers-reduced-motion, a rolagem é na hora.
  menosMovimento = true;
  clicar(new Link('#resultado'));
  assert.deepEqual(resultado.rolagens.at(-1), { behavior: 'auto', block: 'start' });
  menosMovimento = false;
});

test('clique numa âncora de campo: o campo recebe o foco sem tabindex extra', () => {
  const liquido = new Alvo('liquido', { focavel: true });
  alvos.set('liquido', liquido);
  clicar(new Link('#liquido'));
  assert.equal(liquido.focos.length, 1);
  assert.equal(liquido.atributos.has('tabindex'), false);
});

test('clique numa âncora dentro de um <details> fechado abre o <details>', () => {
  const detalhes = { open: false, parentElement: null, closest: (s) => (s === 'details:not([open])' && !detalhes.open ? detalhes : null) };
  const vr = new Alvo('vr', { focavel: true });
  vr.parentElement = detalhes;
  alvos.set('vr', vr);
  clicar(new Link('#vr'));
  assert.equal(detalhes.open, true);
  assert.equal(vr.focos.length, 1);
});

test('"#" e "#top" levam ao topo sem trocar o endereço', () => {
  const antes = local.hash;
  assert.equal(clicar(new Link('#')).defaultPrevented, true);
  assert.equal(clicar(new Link('#top')).defaultPrevented, true);
  assert.equal(rolagensTopo.length, 2);
  assert.equal(local.hash, antes);
});

test('cliques que seguem o normal', () => {
  alvos.set('resultado', new Alvo('resultado'));
  // Link com estado: o hashchange aplica os números.
  assert.equal(clicar(new Link('#f=1000')).defaultPrevented, false);
  // Alvo que não existe, link para fora, nova aba, download, tecla de modificador, botão do meio.
  assert.equal(clicar(new Link('#nao-existe')).defaultPrevented, false);
  assert.equal(clicar(new Link('/clt-x-pj/')).defaultPrevented, false);
  assert.equal(clicar(new Link('#resultado', { target: '_blank' })).defaultPrevented, false);
  assert.equal(clicar(new Link('#resultado', { download: '' })).defaultPrevented, false);
  assert.equal(clicar(new Link('#resultado'), { ctrlKey: true }).defaultPrevented, false);
  assert.equal(clicar(new Link('#resultado'), { button: 1 }).defaultPrevented, false);
  // A ferramenta já tratou o clique (ex.: "Ponha aqui" da CLT x PJ): não mexe.
  const resultado = alvos.get('resultado');
  const evento = clicar(new Link('#resultado'), { defaultPrevented: true });
  assert.equal(evento.defaultPrevented, true);
  assert.equal(resultado.focos.length, 0);
});
