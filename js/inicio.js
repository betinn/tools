/**
 * inicio.js: a página central (index.html). Três coisas, todas opcionais (sem JS, a lista de
 * calculadoras continua lá, com os links):
 *
 * 1. Situações: botões "Recebi uma proposta PJ", "Vou sair do emprego"… que levam direto à
 *    calculadora certa. Saem do atributo data-situacoes de cada cartão (várias separadas por "|").
 *    Cada situação leva ao link do cartão, a não ser que tenha o seu: data-situacoes-links com
 *    "texto=link" (vários separados por "|"), sem número; com número, o campo situacoes da prévia.
 * 2. Busca: filtra os cartões pelo que a pessoa digita, sem acento e sem maiúscula, olhando a
 *    pergunta, o texto, as situações e os sinônimos do atributo data-busca.
 * 3. "Comece pelo seu salário": um campo só. Cada cartão com data-previa="<nome>" carrega
 *    /js/previas/<nome>.js e mostra a resposta para aquele número; tocar no cartão abre a
 *    calculadora já preenchida pelo # (o href que a prévia devolve).
 *
 * Cartão com o atributo hidden (calculadora que ainda não está no ar) fica de fora de tudo.
 *
 * Contrato de /js/previas/<nome>.js (export default):
 *   previa(valor) → { antes, valor, depois, href, situacoes?, formato?: 'real' | 'porcentagem', centavos? } | null
 *   antes e depois são texto curto em volta do número; href, o link com o # já preenchido.
 *   situacoes (opcional): { 'texto da situação': link }, para a situação que não vai ao mesmo lugar do
 *   cartão (ex.: "Chegou o 13º" abre a rescisão no modo 13º).
 */

import { ligarCampoDinheiro } from './campo-dinheiro.js';
import { formatarReal, formatarPorcentagem } from './dinheiro.js';
import { contar, encaixar, animar, DURACAO, CURVA } from './animacao.js';
import { lerEstado, escreverEstado, aoMudarEstado } from './estado-url.js';
import { CONFERIDO_EM_TEXTO } from './fiscal-2026.js';
import { normalizar, filtrar } from './busca.js';

const $ = (s, el = document) => el.querySelector(s);
const cartoes = [...document.querySelectorAll('.lista > li')].filter((li) => !li.hidden);
const linkDe = (li) => $('a.cartao', li);
for (const li of cartoes) li.dataset.href = linkDe(li).getAttribute('href');

for (const el of document.querySelectorAll('[data-conferido-data]')) el.textContent = CONFERIDO_EM_TEXTO;

/* ---- 1. Situações ----------------------------------------------------------------------------- */

const listaSituacoes = $('.situacoes');
const situacoes = [];
/** "Chegou o 13º=/rescisao/#modo=13|…" → { 'Chegou o 13º': '/rescisao/#modo=13' } */
function linksProprios(li) {
  const links = {};
  for (const par of (li.dataset.situacoesLinks || '').split('|')) {
    const i = par.indexOf('=');
    if (i > 0) links[par.slice(0, i).trim()] = par.slice(i + 1).trim();
  }
  return links;
}
for (const li of cartoes) {
  const proprios = linksProprios(li);
  for (const texto of (li.dataset.situacoes || '').split('|').map((t) => t.trim()).filter(Boolean)) {
    const item = document.createElement('li');
    item.className = [...li.classList].find((c) => c.startsWith('ferramenta-')) || '';
    const a = document.createElement('a');
    a.className = 'situacao';
    const base = proprios[texto] || li.dataset.href;
    a.href = base;
    a.textContent = texto;
    item.append(a);
    listaSituacoes.append(item);
    situacoes.push({ a, li, texto, base });
    // Passar o mouse ou o foco numa situação acende o cartão dela.
    const acender = (ligado) => li.classList.toggle('acesa', ligado);
    a.addEventListener('pointerenter', () => acender(true));
    a.addEventListener('pointerleave', () => acender(false));
    a.addEventListener('focus', () => acender(true));
    a.addEventListener('blur', () => acender(false));
  }
}
if (situacoes.length) $('.situacoes-bloco').hidden = false;

/* ---- 2. Busca ---------------------------------------------------------------------------------- */

const busca = $('#busca');
const vazia = $('.busca-vazia');
const textoDe = new Map(
  cartoes.map((li) => [li, normalizar(`${li.textContent} ${li.dataset.situacoes || ''} ${li.dataset.busca || ''}`)]),
);

function aplicarBusca() {
  const achados = new Set(filtrar(busca.value, cartoes, (li) => textoDe.get(li)));
  let i = 0;
  for (const li of cartoes) {
    const estava = !li.classList.contains('fora');
    const fica = achados.has(li);
    li.classList.toggle('fora', !fica);
    if (fica && !estava) encaixar(li, { atraso: 40 * i++ });
  }
  if (achados.size === 0) {
    vazia.textContent = `Nenhuma calculadora com “${busca.value.trim()}”. Apague a busca para ver todas.`;
    vazia.hidden = false;
  } else {
    vazia.hidden = true;
    vazia.textContent = '';
  }
}
if (busca) {
  $('.busca').hidden = false;
  busca.addEventListener('input', aplicarBusca);
  // Enter com uma calculadora só na lista: abre ela.
  busca.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    const visiveis = cartoes.filter((li) => !li.classList.contains('fora'));
    if (visiveis.length === 1) {
      e.preventDefault();
      linkDe(visiveis[0]).click();
    }
  });
}

/* ---- 3. Comece pelo seu salário --------------------------------------------------------------- */

const MINIMO = 100; // abaixo disso (a pessoa ainda está digitando "5"), nenhuma prévia
const comPrevia = cartoes.filter((li) => li.dataset.previa);
const modulos = new Map();
const mostrado = new Map(); // li → último número mostrado, para o número rolar do anterior ao novo
const contas = new Map();
const status = $('#valor-status');
const ver = $('.central-ver');

function carregar(nome) {
  if (!modulos.has(nome)) {
    modulos.set(nome, import(`./previas/${encodeURIComponent(nome)}.js`).then((m) => m.default).catch(() => null));
  }
  return modulos.get(nome);
}

function formatar(r, v) {
  if (r.formato === 'porcentagem') return formatarPorcentagem(v, { casas: 0 });
  return formatarReal(v, { centavos: Boolean(r.centavos) });
}

function blocoPrevia(li) {
  let p = $('.cartao-previa', li);
  if (!p) {
    p = document.createElement('p');
    p.className = 'cartao-previa';
    p.innerHTML = '<span class="previa-antes"></span> <strong class="previa-valor"></strong> <span class="previa-depois"></span>';
    p.hidden = true;
    const texto = $('.cartao-texto', li);
    if (texto) texto.after(p);
    else linkDe(li).append(p);
  }
  return p;
}

function esconderPrevia(li) {
  const p = $('.cartao-previa', li);
  linkDe(li).setAttribute('href', li.dataset.href);
  mostrado.delete(li);
  if (!p || p.hidden) return;
  animar(p, [{ opacity: 1 }, { opacity: 0 }], { duracao: DURACAO.rapida, curva: CURVA.padrao }).then(() => {
    if (!mostrado.has(li)) p.hidden = true;
  });
}

function mostrarPrevia(li, r) {
  const p = blocoPrevia(li);
  $('.previa-antes', p).textContent = r.antes;
  $('.previa-depois', p).textContent = r.depois || '';
  linkDe(li).setAttribute('href', r.href);
  const numero = $('.previa-valor', p);
  const de = mostrado.get(li);
  mostrado.set(li, r.valor);
  contas.get(li)?.parar();
  if (p.hidden) {
    p.hidden = false;
    numero.textContent = formatar(r, r.valor);
    encaixar(p);
    return;
  }
  contas.set(li, contar({ de: de ?? r.valor, para: r.valor, aoPasso: (v) => (numero.textContent = formatar(r, v)) }));
}

let pedido = 0;
async function atualizarPrevias(valor) {
  const meu = ++pedido;
  escreverEstado({ salario: valor ?? null });
  const temValor = valor != null && valor >= MINIMO;
  if (!temValor) for (const { a, base } of situacoes) a.href = base;
  if (!temValor) {
    comPrevia.forEach(esconderPrevia);
    status.textContent = '';
    status.hidden = true;
    ver.hidden = true;
    return;
  }
  const resultados = await Promise.all(
    comPrevia.map(async (li) => {
      const previa = await carregar(li.dataset.previa);
      try {
        return previa ? previa(valor) : null;
      } catch {
        return null;
      }
    }),
  );
  if (meu !== pedido) return; // a pessoa já digitou outro número
  let n = 0;
  const daPrevia = new Map();
  comPrevia.forEach((li, i) => {
    const r = resultados[i];
    if (r && Number.isFinite(r.valor)) {
      daPrevia.set(li, r);
      mostrarPrevia(li, r);
      n++;
    } else esconderPrevia(li);
  });
  // As situações levam o número junto, como o cartão (ou para o link próprio que a prévia der).
  for (const { a, li, texto, base } of situacoes) {
    const r = daPrevia.get(li);
    a.href = r ? r.situacoes?.[texto] || r.href : base;
  }
  status.textContent = n ? `Pronto: ${n} respostas para ${formatarReal(valor, { centavos: false })} nos cartões.` : '';
  status.hidden = n === 0;
  ver.hidden = n === 0;
}

const campoBloco = $('.central-campo');
let espera;
const campo = ligarCampoDinheiro($('#valor'), {
  aoMudar: (v) => {
    clearTimeout(espera);
    espera = setTimeout(() => atualizarPrevias(v), 120);
  },
});
campoBloco.hidden = false;

// Enter ("ok" no teclado do celular): no celular, leva até as respostas; no computador elas já estão
// ao lado do campo.
$('#valor').addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  e.preventDefault();
  clearTimeout(espera);
  atualizarPrevias(campo.valor).then(() => {
    if (!ver.hidden && getComputedStyle(ver).display !== 'none') ver.click();
  });
});

const inicial = lerEstado({ salario: 'numero' }).salario;
if (inicial > 0) {
  campo.definir(inicial);
  atualizarPrevias(inicial);
}
aoMudarEstado(({ salario }) => {
  campo.definir(salario > 0 ? salario : null);
  atualizarPrevias(salario > 0 ? salario : null);
}, { salario: 'numero' });
