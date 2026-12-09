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
 *   outros=100      outros descontos                     (padrão 0)
 *   alvo=6000       líquido que quer receber (quanto pedir de bruto)
 *   aum=500         aumento (em reais, ou em % com aumt=p)
 *   aumt=p          aumento em porcentagem               (padrão: em reais)
 *
 * Links antigos com saude=, vr= e sind= continuam valendo: entram somados em "outros".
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
  salario: 'numero', dep: 'numero', pensao: 'numero', vt: 'numero', vtc: 'numero', outros: 'numero',
  saude: 'numero', vr: 'numero', sind: 'numero', alvo: 'numero', aum: 'numero', aumt: 'texto',
};
const DINHEIRO = ['salario', 'pensao', 'vtc', 'outros', 'alvo', 'aum'];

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
$('#vt-ajuda').textContent = `A empresa desconta até ${pct(VALE_TRANSPORTE_MAXIMO, 0)} do salário.`;

// ---- Resposta ------------------------------------------------------------------------------------
const resultado = criarResultado($('#resultado'), { formatar: realC });
const verConta = $('#ver-conta');
const botaoCompartilhar = $('#resultado [data-acao="compartilhar"]');
const listaConta = $('#conta');

// Linhas da conta: cada uma fica no lugar (mesma chave, mesmo elemento) e só a barra e o valor mudam.
const linhas = new Map();
const posicoes = new WeakMap();

function moverBarra(el, inicio, largura) {
  const de = posicoes.get(el) ?? { inicio, largura: 0 };
  const para = { inicio: Math.max(0, Math.min(1, inicio)), largura: Math.max(0, Math.min(1, largura)) };
  posicoes.set(el, para);
  const t = (p) => `translateX(${(p.inicio * 100).toFixed(3)}%) scaleX(${p.largura.toFixed(4)})`;
  el.style.transform = t(para); // via CSSOM: a CSP só proíbe style="" no HTML
  if (verConta.open && (de.inicio !== para.inicio || de.largura !== para.largura)) {
    animar(el, [{ transform: t(de) }, { transform: t(para) }], { duracao: DURACAO.lenta, curva: CURVA.encaixe });
  }
}

function linha(chave, { nome, valor, sinal = '−', tipo, inicio, largura }) {
  let li = linhas.get(chave);
  if (!li) {
    li = document.createElement('li');
    li.className = 'linha-conta';
    li.dataset.tipo = tipo;
    li.innerHTML =
      '<p class="linha-cabeca"><span class="linha-nome"></span><span class="linha-valor"></span></p>' +
      '<div class="linha-trilho" aria-hidden="true"><div class="linha-barra"></div></div>';
    linhas.set(chave, li);
  }
  $('.linha-nome', li).textContent = nome;
  $('.linha-valor', li).textContent = sinal ? `${sinal} ${realC(valor)}` : realC(valor);
  moverBarra($('.linha-barra', li), inicio, largura);
  return li;
}

const NOMES_OPCIONAIS = { pensao: 'Pensão alimentícia', vt: 'Vale-transporte', outros: 'Outros descontos' };

function desenharConta(r) {
  const b = r.bruto || 1;
  const ordem = [linha('bruto', { nome: 'Salário bruto', valor: r.bruto, sinal: '', tipo: 'bruto', inicio: 0, largura: 1 })];
  let resto = r.bruto;
  const tira = (chave, opcoes) => {
    resto -= opcoes.valor;
    ordem.push(linha(chave, { ...opcoes, inicio: Math.max(0, resto) / b, largura: opcoes.valor / b }));
  };
  tira('inss', { nome: 'INSS', valor: r.inss.valor, tipo: 'inss' });
  tira('ir', { nome: 'Imposto de renda', valor: r.ir.imposto, tipo: 'ir' });
  for (const [chave, valor] of Object.entries(r.descontos)) {
    if (valor > 0) tira(chave, { nome: NOMES_OPCIONAIS[chave] ?? 'Outros descontos', valor, tipo: 'opcional' });
  }
  ordem.push(linha('liquido', { nome: 'Cai na conta', valor: Math.max(0, r.liquido), sinal: '=', tipo: 'liquido', inicio: 0, largura: Math.max(0, r.liquido) / b }));

  const usadas = new Set(ordem);
  for (const [chave, li] of linhas) if (!usadas.has(li)) { li.remove(); linhas.delete(chave); }
  ordem.forEach((li, i) => {
    if (listaConta.children[i] !== li) listaConta.insertBefore(li, listaConta.children[i] ?? null);
  });
}

function item(texto, valor) {
  const li = document.createElement('li');
  const t = document.createElement('span');
  t.textContent = texto;
  li.append(t);
  if (valor != null) {
    const b = document.createElement('b');
    b.textContent = valor;
    li.append(b);
  }
  return li;
}

function desenharInss(r) {
  const itens = r.inss.faixas.map((f) => {
    const faixa = f.de === 0 ? `até ${realC(f.ate)}` : `de ${realC(f.de + 0.01)} a ${realC(f.ate)}`;
    return item(`${pct(f.aliquota, f.aliquota === 0.075 ? 1 : 0)} sobre ${realC(f.ate - f.de)} (${faixa})`, realC(f.valor));
  });
  if (r.bruto > TETO_INSS) itens.push(item(`O que passa de ${realC(TETO_INSS)} (o teto) não paga INSS.`));
  itens.push(item(`Total: ${pct(r.inss.aliquotaEfetiva)} do salário`, realC(r.inss.valor)));
  $('#inss-faixas').replaceChildren(...itens);
}

// O IR da pessoa, em palavras: a base, o imposto pela tabela e a redução de 2026.
function textoIr(r) {
  const { ir, bruto, opcoes } = r;
  const partes = [`o INSS (${realC(r.inss.valor)})`];
  if (opcoes.dependentes) partes.push(`${opcoes.dependentes} dependente${opcoes.dependentes > 1 ? 's' : ''} (${realC(opcoes.dependentes * IRRF.dependente)})`);
  if (opcoes.pensao) partes.push(`a pensão (${realC(opcoes.pensao)})`);
  const deducao = ir.usouSimplificado
    ? `o desconto simplificado de ${realC(IRRF.descontoSimplificado)}, que rende mais que ${partes.join(' e ')}`
    : `${partes.join(', ')}, que rendem mais que o desconto simplificado`;
  let t = `No seu caso, o IR é calculado sobre ${realC(ir.base)}: o bruto menos ${deducao}. `;
  if (ir.impostoTabela === 0) return `${t}Essa base fica abaixo do começo da tabela: IR zero.`;
  t += `Pela tabela, seriam ${realC(ir.impostoTabela)}. `;
  if (ir.imposto === 0) return `${t}Como o bruto é de até ${real(IRRF.reducao.isencaoAte)}, a redução de 2026 tira tudo: IR zero.`;
  if (ir.reducao > 0) return `${t}A redução de 2026 tira ${realC(ir.reducao)} (ela diminui até sumir em ${real(IRRF.reducao.fimDaReducao)}): IR de ${realC(ir.imposto)}.`;
  return `${t}Acima de ${real(IRRF.reducao.fimDaReducao)} de bruto não há redução: IR de ${realC(ir.imposto)}.`;
}

function frase(r) {
  if (r.liquido <= 0) return 'Os descontos passam do salário. Confira os valores.';
  if (r.bruto < 100) return `Salário de ${realC(r.bruto)}? Se quis dizer ${real(r.bruto * 1000)}, toque no botão abaixo do campo.`;
  if (r.bruto < SALARIO_MINIMO) return `Menos que um salário mínimo (${realC(SALARIO_MINIMO)}). Confira se digitou o número inteiro, como 3.200.`;
  const outros = r.totalOpcionais > 0 ? `, IR ${realC(r.ir.imposto)} e outros ${realC(r.totalOpcionais)}` : ` e IR ${realC(r.ir.imposto)}`;
  return `Total de descontos: ${realC(r.totalDescontos)} (INSS ${realC(r.inss.valor)}${outros}).`;
}

let ultimo = null;
const contagens = {};

// Leitor de tela: as respostas dos blocos são anunciadas uma vez, 600 ms depois da última tecla.
const anuncios = {};
function anunciar(id, texto) {
  clearTimeout(anuncios[id]);
  anuncios[id] = setTimeout(() => ($(`#${id}`).textContent = texto), 600);
}

function rolarNumero(el, chave, valor, formatar = real) {
  contagens[chave]?.parar();
  const de = Number(el.dataset.valor);
  el.dataset.valor = String(valor);
  contagens[chave] = contar({ de: Number.isFinite(de) ? de : valor, para: valor, aoPasso: (v) => (el.textContent = formatar(v)) });
}

function lerEntradas() {
  return {
    salario: dinheiro.salario.valor,
    dependentes: dependentes(),
    pensao: dinheiro.pensao.valor ?? 0,
    vt: campoVt.checked,
    vtCusto: campoVt.checked ? dinheiro.vtc.valor : null,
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
    outros: e.outros || null,
    alvo: dinheiro.alvo.valor || null,
    aum: dinheiro.aum.valor || null,
    aumt: modoAumento() === 'p' ? 'p' : null,
  });
}

function resumoAjustes(e) {
  const partes = [];
  if (e.vt) partes.push('vale-transporte');
  if (e.pensao) partes.push(`pensão de ${real(e.pensao)}`);
  if (e.outros) partes.push(`${real(e.outros)} de outros descontos`);
  $('#ajustes-resumo').textContent = partes.length ? `Agora: ${partes.join(', ')}` : 'Vale-transporte, pensão, outros descontos';
}

// Valor abaixo de R$ 100 (quem digita "5" querendo dizer "5 mil"): um botão oferece o valor em milhares.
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

function atualizar() {
  const e = lerEntradas();
  guardar(e);
  resumoAjustes(e);
  desenharSugestao(e.salario);
  const tem = e.salario > 0;
  verConta.hidden = !tem;
  botaoCompartilhar.hidden = !tem;

  if (tem) {
    const r = contaLiquido(e);
    ultimo = r;
    resultado.mostrar({ valor: Math.max(0, r.liquido), frase: frase(r) });
    desenharConta(r);
    desenharInss(r);
    $('#ir-texto').textContent = textoIr(r);
    $('#fgts-texto').textContent = `A empresa ainda deposita ${realC(r.fgts)} de FGTS por mês, por cima do salário.`;
  } else {
    ultimo = null;
    resultado.limpar('Digite o salário bruto para ver o líquido.');
  }
  desenharInverso(e);
  desenharAumento(e);
  desenharAno(e);
  desenharVoltar();
}

// ---- Quanto pedir de bruto -------------------------------------------------------------------------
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
  let texto = `Deixa ${realC(r.liquido)} na conta, com INSS de ${realC(r.inss.valor)} e IR de ${realC(r.ir.imposto)}`;
  texto += r.totalOpcionais > 0 ? `, mais ${realC(r.totalOpcionais)} dos seus outros descontos.` : '.';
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

function irParaSalario() {
  const campo = $('#salario');
  campo.scrollIntoView({ behavior: semMovimento() ? 'auto' : 'smooth', block: 'center' });
  if (!toqueSo()) campo.focus({ preventScroll: true });
}

$('#usar-bruto').addEventListener('click', () => {
  if (!inversoAtual) return;
  const anterior = dinheiro.salario.valor ?? 0;
  history.pushState({ ...(history.state ?? {}), [MARCA]: anterior, bruto: inversoAtual.bruto, alvo: inversoAtual.alvo }, '', location.href);
  dinheiro.salario.definir(inversoAtual.bruto);
  atualizar();
  irParaSalario();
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
  irParaSalario();
});

// ---- Aumento ------------------------------------------------------------------------------------
let aumentoAtual = null;
function desenharAumento(e) {
  const v = dinheiro.aum.valor;
  const caixa = $('#aumento-resposta');
  const a = e.salario > 0 && v > 0 ? comAumento(e, modoAumento() === 'p' ? { porcentagem: v / 100 } : { valor: v }) : null;
  aumentoAtual = a;
  const abrir = caixa.hidden && a != null;
  caixa.hidden = a == null;
  $('#aumento-vazio').hidden = a != null || e.salario > 0;
  if (!a) return;
  if (abrir) encaixar(caixa);
  rolarNumero($('#aumento-valor'), 'aumento', a.ganho, realC);
  let texto = `De ${realC(a.antes.liquido)} para ${realC(a.depois.liquido)}. De cada R$ 100 do aumento, R$ ${Math.round(Math.max(0, a.fica) * 100)} ficam com você; o resto vai para INSS e IR.`;
  if (a.antes.bruto <= IRRF.reducao.isencaoAte && a.depois.bruto > IRRF.reducao.isencaoAte) {
    texto += ` Com o aumento, o bruto passa de ${real(IRRF.reducao.isencaoAte)} e o IR deixa de ser zero.`;
  }
  $('#aumento-explica').textContent = texto;
  anunciar('aumento-anuncio', `Seu líquido sobe ${realC(a.ganho)}. ${texto}`);
}

// ---- 13º e férias --------------------------------------------------------------------------------
function desenharAno(e) {
  const lista = $('#ano-lista');
  const tem = e.salario > 0;
  lista.hidden = !tem;
  $('#ano-vazio').hidden = tem;
  if (!tem) return;
  const a = anoInteiro(e);
  rolarNumero($('#ano-p1'), 'p1', a.decimo.primeira, realC);
  rolarNumero($('#ano-p2'), 'p2', a.decimo.segunda, realC);
  rolarNumero($('#ano-ferias'), 'ferias', a.ferias.liquido, realC);
  rolarNumero($('#ano-total'), 'total', a.bolso);
}

// ---- Compartilhar --------------------------------------------------------------------------------
ligarCompartilhar(botaoCompartilhar, {
  titulo: 'Calculadora de salário líquido 2026',
  texto: () => {
    if (!ultimo) return 'Calculadora de salário líquido 2026, com INSS e IR:';
    let t = `Com salário bruto de ${real(ultimo.bruto)}, caem ${realC(Math.max(0, ultimo.liquido))} na conta por mês em 2026.`;
    if (aumentoAtual) t += ` Com o aumento de ${realC(aumentoAtual.aumento)} (${pct(aumentoAtual.porcentagem)}), o líquido sobe ${realC(aumentoAtual.ganho)}.`;
    if (inversoAtual) t += ` Para receber ${real(inversoAtual.alvo)} líquidos, é preciso ${real(inversoAtual.bruto)} de bruto.`;
    return `${t} Veja a conta:`;
  },
});

// ---- Estado inicial pelo link ---------------------------------------------------------------------
function aplicarEstado(s) {
  for (const id of ['salario', 'pensao', 'vtc', 'alvo', 'aum']) {
    const v = s[id];
    dinheiro[id].definir(v != null && v >= 0 ? v : null);
  }
  const outros = ['outros', 'saude', 'vr', 'sind'].reduce((t, k) => t + (s[k] > 0 ? s[k] : 0), 0);
  dinheiro.outros.definir(outros > 0 ? Math.round(outros * 100) / 100 : null);
  campoDep.value = s.dep != null && s.dep >= 0 ? Math.min(10, Math.round(s.dep)) : 0;
  campoVt.checked = s.vt === 1;
  $('#campo-vt-custo').hidden = !campoVt.checked;
  $(`input[name="aumt"][value="${s.aumt === 'p' ? 'p' : 'r'}"]`).checked = true;
  desenharModoAumento();
  // Valor vindo do link: o bloco fica aberto, para a pessoa ver o que entrou na conta.
  if (['pensao', 'vt', 'outros', 'saude', 'vr', 'sind'].some((k) => s[k] != null)) $('#ajustes').open = true;
  if (s.alvo != null) $('#inverso').open = true;
  if (s.aum != null) $('#aumento').open = true;
}

aplicarEstado(lerEstado(TIPOS));
atualizar();
aoMudarEstado((s) => {
  aplicarEstado(s);
  atualizar();
}, TIPOS);
