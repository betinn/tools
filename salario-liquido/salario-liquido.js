/**
 * salario-liquido.js: a página da calculadora de salário líquido. A conta fica em ./conta.js (testada);
 * aqui só a tela.
 *
 * Estado no fragmento da URL (nunca na query string). Valores em reais, com ponto decimal, sem milhar.
 * Chaves vazias ou com o valor padrão ficam de fora do link.
 *
 *   salario=5000    salário bruto por mês
 *   dep=2           dependentes no IR                    (padrão 0)
 *   pensao=800      pensão alimentícia descontada        (padrão 0)
 *   vt=1            recebe vale-transporte               (padrão: não)
 *   vtc=220         custo das passagens no mês           (padrão: 6% do salário)
 *   saude=150       plano de saúde descontado            (padrão 0)
 *   vr=40           VR/VA descontado                     (padrão 0)
 *   sind=30         sindicato                            (padrão 0)
 *   outros=100      outros descontos                     (padrão 0)
 *   alvo=6000       líquido que quer receber (caminho inverso)
 *   aum=500         aumento (em reais, ou em % com aumt=p)
 *   aumt=p          aumento em porcentagem               (padrão: em reais)
 *
 * Exemplos: #salario=5000   #salario=7000&dep=1&vt=1   #alvo=6000
 */

import { ligarCampoDinheiro } from '/js/campo-dinheiro.js';
import { lerEstado, escreverEstado, aoMudarEstado } from '/js/estado-url.js';
import { ligarCompartilhar } from '/js/compartilhar.js';
import { criarResultado } from '/js/resultado.js';
import { formatarReal, formatarPorcentagem } from '/js/dinheiro.js';
import { animar, encaixar, contar, semMovimento, DURACAO, CURVA } from '/js/animacao.js';
import { SALARIO_MINIMO, TETO_INSS, IRRF, VALE_TRANSPORTE_MAXIMO } from '/js/fiscal-2026.js';
import { contaLiquido, brutoPara, comAumento, anoInteiro } from './conta.js';

const $ = (s, raiz = document) => raiz.querySelector(s);
const $$ = (s, raiz = document) => [...raiz.querySelectorAll(s)];
const real = (v) => formatarReal(v, { centavos: false });
const realC = (v) => formatarReal(v);
const pct = (v, casas = 1) => formatarPorcentagem(v, { casas });
const toqueSo = () => !matchMedia('(hover: hover) and (pointer: fine)').matches;

const TIPOS = {
  salario: 'numero', dep: 'numero', pensao: 'numero', vt: 'numero', vtc: 'numero', saude: 'numero',
  vr: 'numero', sind: 'numero', outros: 'numero', alvo: 'numero', aum: 'numero', aumt: 'texto',
};
const DINHEIRO = ['salario', 'pensao', 'vtc', 'saude', 'vr', 'sind', 'outros', 'alvo', 'aum'];

// ---- Campos -----------------------------------------------------------------------------------
const dinheiro = {};
for (const id of DINHEIRO) dinheiro[id] = ligarCampoDinheiro($(`#${id}`), { aoMudar: () => atualizar() });
const campoDep = $('#dep');
const campoVt = $('#vt');

function dependentes() {
  const n = Math.round(Number(campoDep.value));
  if (campoDep.value.trim() === '' || !Number.isFinite(n)) return 0;
  return Math.min(10, Math.max(0, n));
}
campoDep.addEventListener('input', () => atualizar());
campoDep.addEventListener('blur', () => {
  campoDep.value = dependentes();
  atualizar();
});
for (const botao of $$('.passador-botao')) {
  botao.addEventListener('click', () => {
    campoDep.value = Math.min(10, Math.max(0, dependentes() + Number(botao.dataset.passo)));
    animar(campoDep, [{ transform: 'scale(1.12)' }, { transform: 'none' }], { duracao: DURACAO.media, curva: CURVA.encaixe });
    atualizar();
  });
}
campoVt.addEventListener('change', () => {
  const caixa = $('#campo-vt-custo');
  caixa.hidden = !campoVt.checked;
  if (campoVt.checked) encaixar(caixa);
  atualizar();
});
for (const r of $$('input[name="aumt"]')) r.addEventListener('change', () => { desenharModoAumento(); atualizar(); });
$('#campos').addEventListener('submit', (e) => e.preventDefault());
for (const id of ['salario', 'alvo', 'aum']) {
  $(`#${id}`).addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } });
}

const modoAumento = () => ($('input[name="aumt"]:checked')?.value === 'p' ? 'p' : 'r');
function desenharModoAumento() {
  const p = modoAumento() === 'p';
  $('#aum-rotulo').textContent = p ? 'Aumento, em porcentagem' : 'Aumento por mês, em reais';
  $('#aum-prefixo').hidden = p;
  $('#aum-sufixo').hidden = !p;
}
$('#vt-ajuda').textContent = `A empresa pode descontar até ${pct(VALE_TRANSPORTE_MAXIMO, 0)} do salário.`;

// ---- Resultado ---------------------------------------------------------------------------------
const raizResultado = $('#resultado');
const resultado = criarResultado(raizResultado, { formatar: realC });
const barraAcao = $('#barra-acao');
const listaConta = $('#conta');

// Linhas da conta: cada uma fica no lugar (mesma chave, mesmo elemento) e só a barra e o valor mudam.
// As novas entram encaixando, uma depois da outra.
const linhas = new Map();
const posicoes = new WeakMap();

function moverBarra(el, inicio, largura) {
  const de = posicoes.get(el) ?? { inicio, largura: 0 };
  const para = { inicio: Math.max(0, Math.min(1, inicio)), largura: Math.max(0, Math.min(1, largura)) };
  posicoes.set(el, para);
  const t = (p) => `translateX(${(p.inicio * 100).toFixed(3)}%) scaleX(${p.largura.toFixed(4)})`;
  el.style.transform = t(para); // via CSSOM: a CSP só proíbe style="" no HTML
  if (de.inicio !== para.inicio || de.largura !== para.largura) {
    animar(el, [{ transform: t(de) }, { transform: t(para) }], { duracao: DURACAO.lenta, curva: CURVA.encaixe });
  }
}

function linha(chave, { nome, etiqueta = '', valor, sinal = '−', tipo, inicio, largura, detalhe = null }) {
  let li = linhas.get(chave);
  const nova = !li;
  if (nova) {
    li = document.createElement('li');
    li.className = 'linha-conta';
    li.dataset.tipo = tipo;
    li.innerHTML =
      '<p class="linha-cabeca"><span class="linha-nome"></span><span class="linha-valor"></span></p>' +
      '<div class="linha-trilho" aria-hidden="true"><div class="linha-barra"></div></div>';
    linhas.set(chave, li);
  }
  const nomeEl = $('.linha-nome', li);
  nomeEl.textContent = nome;
  if (etiqueta) {
    const e = document.createElement('span');
    e.className = 'linha-etiqueta';
    e.textContent = etiqueta;
    nomeEl.append(' ', e);
  }
  $('.linha-valor', li).textContent = sinal ? `${sinal} ${realC(valor)}` : realC(valor);
  moverBarra($('.linha-barra', li), inicio, largura);

  let det = $('.linha-detalhe', li);
  if (detalhe) {
    if (!det) {
      det = document.createElement('details');
      det.className = 'linha-detalhe';
      det.innerHTML = '<summary></summary><ul></ul>';
      li.append(det);
    }
    $('summary', det).textContent = detalhe.resumo;
    $('ul', det).replaceChildren(
      ...detalhe.itens.map(([texto, v]) => {
        const item = document.createElement('li');
        const t = document.createElement('span');
        t.textContent = texto;
        item.append(t);
        if (v != null) {
          const b = document.createElement('b');
          b.textContent = v;
          item.append(b);
        }
        return item;
      }),
    );
  } else det?.remove();
  return { li, nova };
}

const NOMES_OPCIONAIS = {
  pensao: 'Pensão alimentícia',
  vt: 'Vale-transporte',
  saude: 'Plano de saúde',
  vr: 'VR e VA',
  sindicato: 'Sindicato',
  outros: 'Outros descontos',
};

function detalheInss(r) {
  const itens = r.inss.faixas.map((f) => {
    const faixa = f.de === 0 ? `até ${realC(f.ate)}` : `de ${realC(f.de + 0.01)} a ${realC(f.ate)}`;
    return [`${pct(f.aliquota, f.aliquota === 0.075 ? 1 : 0)} sobre ${realC(f.ate - f.de)} (${faixa})`, realC(f.valor)];
  });
  if (r.bruto > TETO_INSS) itens.push([`O que passa de ${realC(TETO_INSS)} (o teto) não paga INSS.`, null]);
  itens.push([`Total: ${pct(r.inss.aliquotaEfetiva)} do salário, e não a alíquota da última faixa.`, null]);
  return { resumo: 'Ver faixa por faixa', itens };
}

function detalheIr(r) {
  const { ir, irLegal, bruto, opcoes } = r;
  const itens = [];
  const partes = [`INSS ${realC(r.inss.valor)}`];
  if (opcoes.dependentes) partes.push(`${opcoes.dependentes} dependente${opcoes.dependentes > 1 ? 's' : ''} ${realC(opcoes.dependentes * IRRF.dependente)}`);
  if (opcoes.pensao) partes.push(`pensão ${realC(opcoes.pensao)}`);
  if (ir.usouSimplificado) {
    const legais = partes.length > 1 ? `${partes.join(' + ')} = ${realC(irLegal.deducao)}` : `só o INSS, ${realC(irLegal.deducao)}`;
    itens.push([`Dedução: desconto simplificado. Rende mais que as deduções legais (${legais}).`, `− ${realC(ir.deducao)}`]);
  } else {
    itens.push([`Dedução: ${partes.join(' + ')}. Rende mais que o desconto simplificado de ${realC(IRRF.descontoSimplificado)}.`, `− ${realC(ir.deducao)}`]);
  }
  itens.push([`Base do imposto: ${realC(bruto)} − ${realC(ir.deducao)}`, realC(ir.base)]);
  if (ir.aliquota === 0) itens.push(['Pela tabela: base isenta', realC(0)]);
  else {
    const faixa = IRRF.faixas.find((f) => f.aliquota === ir.aliquota);
    itens.push([`Pela tabela: ${pct(ir.aliquota)} da base − ${realC(faixa.deduzir)}`, realC(ir.impostoTabela)]);
  }
  if (ir.reducao > 0) {
    const r2026 = IRRF.reducao;
    const porque = bruto <= r2026.isencaoAte
      ? `até ${real(r2026.isencaoAte)} de bruto, o imposto zera`
      : `${realC(r2026.constante)} − ${String(r2026.fator * 100).replace('.', ',')}% de ${realC(bruto)}`;
    itens.push([`Redução de 2026 (Lei 15.270/2025): ${porque}`, `− ${realC(ir.reducao)}`]);
  } else if (bruto > IRRF.reducao.fimDaReducao && ir.impostoTabela > 0) {
    itens.push([`Sem a redução de 2026: ela vale só até ${realC(IRRF.reducao.fimDaReducao)} de bruto.`, null]);
  }
  itens.push(['Imposto de renda do mês', realC(ir.imposto)]);
  return { resumo: 'Ver como o IR foi calculado', itens };
}

function desenharConta(r) {
  const b = r.bruto || 1;
  const ordem = [];
  ordem.push(linha('bruto', { nome: 'Salário bruto', valor: r.bruto, sinal: '', tipo: 'bruto', inicio: 0, largura: 1 }));
  let resto = r.bruto;
  const tira = (chave, opcoes) => {
    resto -= opcoes.valor;
    ordem.push(linha(chave, { ...opcoes, inicio: Math.max(0, resto) / b, largura: opcoes.valor / b }));
  };
  tira('inss', { nome: 'INSS', valor: r.inss.valor, tipo: 'inss', detalhe: detalheInss(r) });
  const isento = r.ir.imposto === 0 && r.ir.reducao > 0;
  tira('ir', { nome: 'Imposto de renda', etiqueta: isento ? 'zerado em 2026' : r.ir.reducao > 0 ? 'com redução de 2026' : '', valor: r.ir.imposto, tipo: 'ir', detalhe: detalheIr(r) });
  for (const [chave, valor] of Object.entries(r.descontos)) {
    if (valor > 0) tira(chave, { nome: NOMES_OPCIONAIS[chave], valor, tipo: 'opcional' });
  }
  ordem.push(linha('liquido', { nome: 'Cai na conta', valor: Math.max(0, r.liquido), sinal: '=', tipo: 'liquido', inicio: 0, largura: Math.max(0, r.liquido) / b }));

  const usadas = new Set(ordem.map((o) => o.li));
  for (const [chave, li] of linhas) {
    if (!usadas.has(li)) {
      li.remove();
      linhas.delete(chave);
    }
  }
  let atraso = 0;
  ordem.forEach(({ li, nova }, i) => {
    if (listaConta.children[i] !== li) listaConta.insertBefore(li, listaConta.children[i] ?? null);
    if (nova) {
      encaixar(li, { atraso });
      atraso += 70;
    }
  });
}

let ultimo = null;
let contagens = {};

// Leitor de tela: as respostas extras são anunciadas uma vez, 600 ms depois da última tecla, já com o
// número final (o número na tela rola quadro a quadro e não é anunciado).
const anuncios = {};
function anunciar(id, texto) {
  clearTimeout(anuncios[id]);
  anuncios[id] = setTimeout(() => ($(`#${id}`).textContent = texto), 600);
}

function rolarNumero(el, chave, valor, formatar = real) {
  contagens[chave]?.parar();
  const de = Number(el.dataset.valor);
  el.dataset.valor = String(valor);
  contagens[chave] = contar({ de: Number.isFinite(de) && el.dataset.valor !== '' ? de : valor, para: valor, aoPasso: (v) => (el.textContent = formatar(v)) });
}

function lerEntradas() {
  return {
    salario: dinheiro.salario.valor,
    dependentes: dependentes(),
    pensao: dinheiro.pensao.valor ?? 0,
    vt: campoVt.checked,
    vtCusto: campoVt.checked ? dinheiro.vtc.valor : null,
    saude: dinheiro.saude.valor ?? 0,
    vr: dinheiro.vr.valor ?? 0,
    sindicato: dinheiro.sind.valor ?? 0,
    outros: dinheiro.outros.valor ?? 0,
  };
}

function guardar(e) {
  escreverEstado({
    salario: e.salario,
    dep: e.dependentes || null,
    pensao: e.pensao || null,
    vt: e.vt ? 1 : null,
    vtc: e.vt ? e.vtCusto : null,
    saude: e.saude || null,
    vr: e.vr || null,
    sind: e.sindicato || null,
    outros: e.outros || null,
    alvo: dinheiro.alvo.valor || null,
    aum: dinheiro.aum.valor || null,
    aumt: modoAumento() === 'p' ? 'p' : null,
  });
}

function resumoAjustes(e) {
  const partes = [];
  if (e.pensao) partes.push(`pensão de ${real(e.pensao)}`);
  if (e.vt) partes.push('vale-transporte');
  const fixos = e.saude + e.vr + e.sindicato + e.outros;
  if (fixos) partes.push(`${real(fixos)} em outros descontos`);
  const resumo = $('#ajustes-resumo');
  resumo.textContent = partes.length ? `Agora: ${partes.join(', ')}.` : 'Nenhum agora. Pensão, vale-transporte, plano de saúde, VR/VA, sindicato.';
}

// Valor abaixo de um salário mínimo (quem digita "5" querendo dizer "5 mil"): a conta aparece, e um
// botão oferece o valor em milhares.
function desenharSugestao(v) {
  const caixa = $('#sugestoes');
  caixa.replaceChildren();
  const mostrar = v > 0 && v < 100;
  caixa.hidden = !mostrar;
  if (!mostrar) return;
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'botao botao-pequeno';
  b.textContent = `Quis dizer ${real(v * 1000)}?`;
  b.addEventListener('click', () => {
    dinheiro.salario.definir(v * 1000);
    atualizar();
  });
  caixa.append(b);
}

function frase(r) {
  if (r.liquido <= 0) return 'Os descontos passam do salário. Confira os valores.';
  if (r.bruto < 100) return `Salário de ${realC(r.bruto)}? Se quis dizer ${real(r.bruto * 1000)}, toque no botão abaixo do campo.`;
  if (r.bruto < SALARIO_MINIMO) return `Menos que um salário mínimo (${realC(SALARIO_MINIMO)}). Confira se digitou o número inteiro, como 3.200.`;
  const cem = Math.round((r.liquido / r.bruto) * 100);
  let f = `De cada R$ 100 do salário, R$ ${cem} chegam a você.`;
  if (r.ir.imposto === 0 && r.ir.reducao > 0) f += ' Sem IR: até R$ 5 mil, ele zera em 2026.';
  return f;
}

function atualizar() {
  const e = lerEntradas();
  guardar(e);
  resumoAjustes(e);
  desenharSugestao(e.salario);

  if (!(e.salario > 0)) {
    ultimo = null;
    resultado.limpar('Digite o salário bruto para ver o líquido.');
    barraAcao.hidden = true;
    desenharInverso(e);
    desenharAumento(e);
    desenharAno(e);
    desenharVoltar();
    return;
  }
  const primeira = !ultimo;
  const r = contaLiquido(e);
  ultimo = r;
  resultado.mostrar({ valor: Math.max(0, r.liquido), frase: frase(r) });
  desenharConta(r);
  rolarNumero($('#fgts'), 'fgts', r.fgts);
  $('#custo').textContent = `${real(r.custoEmpresa.simples)} a ${real(r.custoEmpresa.outras)}`;
  $('#efetiva').textContent = pct(r.aliquotaEfetiva);
  $('#barra-resumo').textContent = `Cai na conta: ${realC(Math.max(0, r.liquido))} por mês`;
  barraAcao.hidden = false;
  if (primeira) {
    encaixar($('.so-com-resultado'));
    if (!semMovimento()) encaixar(barraAcao);
  }
  desenharInverso(e);
  desenharAumento(e);
  desenharAno(e);
  desenharVoltar();
}

// ---- Caminho inverso ----------------------------------------------------------------------------
let inversoAtual = null;
function desenharInverso(e) {
  const alvo = dinheiro.alvo.valor;
  const caixa = $('#inverso-resposta');
  const bruto = alvo > 0 ? brutoPara(alvo, e) : null;
  inversoAtual = bruto && { alvo, bruto };
  const abrir = caixa.hidden && bruto != null;
  caixa.hidden = bruto == null;
  if (bruto == null) return;
  if (abrir) encaixar(caixa);
  rolarNumero($('#inverso-valor'), 'inverso', bruto, realC);
  const r = contaLiquido({ ...e, salario: bruto });
  const dep = e.dependentes ? `Com ${e.dependentes} dependente${e.dependentes > 1 ? 's' : ''}` : 'Sem dependentes';
  let texto = `${dep}${r.totalOpcionais > 0 ? ' e com os mesmos descontos' : ''}, ${realC(bruto)} de bruto deixam ${realC(r.liquido)} na conta: INSS de ${realC(r.inss.valor)} e IR de ${realC(r.ir.imposto)}`;
  texto += r.totalOpcionais > 0 ? `, mais ${realC(r.totalOpcionais)} dos outros descontos.` : '.';
  if (e.salario > 0) {
    const dif = bruto - e.salario;
    if (Math.abs(dif) >= 1) texto += ` São ${real(Math.abs(dif))} ${dif > 0 ? 'a mais' : 'a menos'} que o salário digitado lá em cima, o que você tem ou que te ofereceram (${pct(Math.abs(dif) / e.salario)}).`;
  }
  $('#inverso-explica').textContent = texto;
  anunciar('inverso-anuncio', `Peça ${realC(bruto)} de salário bruto. ${texto}`);
}
// "Ver a conta com esse salário" troca o salário do campo pelo bruto calculado. Para dar para desfazer:
// antes da troca, a página cria uma entrada nova no histórico (o voltar do celular volta ao salário de
// antes) e guarda nela o salário anterior, que aparece num botão "Voltar para o meu salário".
// O estado-url.js só usa replaceState e preserva history.state, então a marca fica na entrada nova.
const MARCA = 'salarioLiquidoAnterior';
const curto = (v) => realC(v).replace(/,00$/, '');
const marcaAtual = () => (history.state && MARCA in history.state ? history.state[MARCA] : undefined);

function desenharVoltar() {
  const anterior = marcaAtual();
  const mostrar = anterior !== undefined && dinheiro.salario.valor === history.state.bruto;
  const rotulo = anterior > 0 ? `Voltar para o meu salário (${curto(anterior)})` : 'Voltar para o campo vazio';
  const caixa = $('#voltar-salario');
  const abrir = caixa.hidden && mostrar;
  caixa.hidden = !mostrar;
  if (mostrar) {
    $('#voltar-texto').textContent = `A conta agora usa o bruto que dá ${curto(history.state.alvo)} líquidos.`;
    if (abrir) encaixar(caixa);
  }
  for (const b of $$('[data-acao="voltar-salario"]')) {
    b.textContent = rotulo;
    if (b.closest('#inverso')) b.hidden = !mostrar;
  }
  $('#usar-bruto').hidden = mostrar;
}

$('#usar-bruto').addEventListener('click', () => {
  if (!inversoAtual) return;
  const anterior = dinheiro.salario.valor ?? 0;
  history.pushState({ ...(history.state ?? {}), [MARCA]: anterior, bruto: inversoAtual.bruto, alvo: inversoAtual.alvo }, '', location.href);
  dinheiro.salario.definir(inversoAtual.bruto);
  atualizar();
  const alvo = $('#salario');
  alvo.scrollIntoView({ behavior: semMovimento() ? 'auto' : 'smooth', block: 'center' });
  if (!toqueSo()) $('#salario').focus({ preventScroll: true });
});

for (const b of $$('[data-acao="voltar-salario"]')) {
  // O mesmo que o voltar do navegador: tira a entrada criada pela troca.
  b.addEventListener('click', () => {
    if (marcaAtual() !== undefined) history.back();
  });
}

// Voltar e avançar entre a conta da pessoa e a do bruto calculado: o # de cada entrada leva os números.
window.addEventListener('popstate', () => {
  aplicarEstado(lerEstado(TIPOS));
  atualizar();
  const campo = $('#salario');
  campo.scrollIntoView({ behavior: semMovimento() ? 'auto' : 'smooth', block: 'center' });
  if (!toqueSo()) campo.focus({ preventScroll: true });
});

function irParaInverso() {
  const secao = $('#inverso');
  secao.scrollIntoView({ behavior: semMovimento() ? 'auto' : 'smooth', block: 'start' });
  // No computador, o campo já fica pronto para digitar; no celular, só o título, para o teclado não abrir sozinho.
  if (toqueSo()) $('#inverso-titulo').focus({ preventScroll: true });
  else $('#alvo').focus({ preventScroll: true });
  encaixar(secao);
}
for (const b of $$('[data-acao="inverso"]')) b.addEventListener('click', irParaInverso);

// ---- Aumento ------------------------------------------------------------------------------------
let aumentoAtual = null;
function desenharAumento(e) {
  const v = dinheiro.aum.valor;
  const caixa = $('#aumento-resposta');
  const a = e.salario > 0 && v > 0 ? comAumento(e, modoAumento() === 'p' ? { porcentagem: v / 100 } : { valor: v }) : null;
  aumentoAtual = a;
  const abrir = caixa.hidden && a != null;
  caixa.hidden = a == null;
  $('#aumento-vazio').hidden = a != null;
  $('#aumento-vazio').textContent = e.salario > 0 ? 'Digite o aumento para ver quanto chega na sua conta.' : 'Digite o salário lá em cima e o aumento aqui.';
  if (!a) return;
  if (abrir) encaixar(caixa);
  rolarNumero($('#aumento-valor'), 'aumento', a.ganho, realC);
  const barra = $('#divisao-fica');
  const fica = Math.max(0, Math.min(1, a.fica));
  barra.style.transform = `scaleX(${fica.toFixed(4)})`;
  const de = Number(barra.dataset.fica);
  barra.dataset.fica = String(fica);
  animar(barra, [{ transform: `scaleX(${Number.isFinite(de) ? de : 0})` }, { transform: `scaleX(${fica.toFixed(4)})` }], { duracao: DURACAO.lenta, curva: CURVA.encaixe });
  const cem = Math.round(fica * 100);
  let texto = `Aumento de ${realC(a.aumento)} (${pct(a.porcentagem)}): o bruto vai de ${realC(a.antes.bruto)} para ${realC(a.depois.bruto)} e o líquido, de ${realC(a.antes.liquido)} para ${realC(a.depois.liquido)}. `;
  texto += `De cada R$ 100 do aumento, R$ ${cem} ficam com você; o resto vai para INSS e IR.`;
  if (a.antes.bruto <= IRRF.reducao.isencaoAte && a.depois.bruto > IRRF.reducao.isencaoAte) {
    texto += ` Uma parte some porque o salário passa de ${real(IRRF.reducao.isencaoAte)} e o IR deixa de ser zero.`;
  }
  $('#aumento-explica').textContent = texto;
  anunciar('aumento-anuncio', `Seu líquido sobe ${realC(a.ganho)}. ${texto}`);
}

// ---- Ano inteiro --------------------------------------------------------------------------------
function desenharAno(e) {
  const lista = $('#ano-lista');
  const tem = e.salario > 0;
  const abrir = lista.hidden && tem;
  lista.hidden = !tem;
  $('#ano-vazio').hidden = tem;
  if (!tem) return;
  if (abrir) encaixar(lista);
  const a = anoInteiro(e);
  rolarNumero($('#ano-p1'), 'p1', a.decimo.primeira, realC);
  rolarNumero($('#ano-p2'), 'p2', a.decimo.segunda, realC);
  rolarNumero($('#ano-ferias'), 'ferias', a.ferias.liquido, realC);
  rolarNumero($('#ano-total'), 'total', a.bolso);
  rolarNumero($('#ano-fgts'), 'fgtsAno', a.fgts);
  let nota = `${realC(a.ferias.bruto)} brutos, menos INSS (${realC(a.ferias.inss)}) e IR (${realC(a.ferias.ir)})${a.ferias.descontos > 0 ? ` e os outros descontos (${realC(a.ferias.descontos)})` : ''}.`;
  if (a.ferias.ir > 0 && a.mes.ir.imposto === 0) nota += ` Com o 1/3, o mês das férias passa de ${real(IRRF.reducao.isencaoAte)} e tem IR, mesmo sem IR nos outros meses.`;
  $('#ano-ferias-nota').textContent = nota;
  $('#ano-p2-nota').textContent = `até 20 de dezembro: a outra metade menos o INSS (${realC(a.decimo.inss)}) e o IR (${realC(a.decimo.ir)}) do 13º inteiro`;
}

// ---- Compartilhar --------------------------------------------------------------------------------
for (const b of $$('[data-acao="compartilhar"]')) {
  ligarCompartilhar(b, {
    titulo: 'Calculadora de salário líquido 2026',
    texto: () => {
      if (!ultimo) return 'Calculadora de salário líquido 2026, com INSS e IR:';
      let t = `Com salário bruto de ${real(ultimo.bruto)}, caem ${realC(Math.max(0, ultimo.liquido))} na conta por mês em 2026.`;
      if (aumentoAtual) t += ` Com o aumento de ${realC(aumentoAtual.aumento)} (${pct(aumentoAtual.porcentagem)}), o líquido sobe ${realC(aumentoAtual.ganho)}.`;
      if (inversoAtual) t += ` Para receber ${real(inversoAtual.alvo)} líquidos, é preciso ${real(inversoAtual.bruto)} de bruto.`;
      return `${t} Veja a conta:`;
    },
  });
}

// ---- Estado inicial pelo link ---------------------------------------------------------------------
function aplicarEstado(s) {
  const mapa = { salario: 'salario', pensao: 'pensao', vtc: 'vtc', saude: 'saude', vr: 'vr', sind: 'sind', outros: 'outros', alvo: 'alvo', aum: 'aum' };
  for (const [chave, id] of Object.entries(mapa)) {
    const v = s[chave];
    dinheiro[id].definir(v != null && v >= 0 ? v : null);
  }
  campoDep.value = s.dep != null && s.dep >= 0 ? Math.min(10, Math.round(s.dep)) : 0;
  campoVt.checked = s.vt === 1;
  $('#campo-vt-custo').hidden = !campoVt.checked;
  $(`input[name="aumt"][value="${s.aumt === 'p' ? 'p' : 'r'}"]`).checked = true;
  desenharModoAumento();
  // Desconto vindo do link: o painel fica aberto, para a pessoa ver o que entrou na conta.
  if (['pensao', 'vt', 'saude', 'vr', 'sind', 'outros'].some((k) => s[k] != null)) $('#ajustes').open = true;
}

aplicarEstado(lerEstado(TIPOS));
atualizar();
aoMudarEstado((s) => {
  aplicarEstado(s);
  atualizar();
}, TIPOS);

// O resumo da barra presa só aparece quando o número grande saiu da tela (no celular).
if ('IntersectionObserver' in window) {
  new IntersectionObserver(([entrada]) => {
    $('#barra-resumo').hidden = entrada.isIntersecting;
  }).observe($('.resultado-numero'));
}
