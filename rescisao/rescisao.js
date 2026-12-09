/**
 * rescisao.js: a tela da calculadora de rescisão e 13º (as contas, testadas, ficam em ./conta.js).
 * Estado no fragmento da URL; chaves com o valor padrão ficam de fora. Valores em reais, datas aaaa-mm-dd.
 *   modo=13 (só o 13º) · tipo (chave de TIPOS) · sal · adm · saida (último dia) · fim (contrato com prazo)
 *   aviso (indenizado|trabalhado|nao-cumprido|dispensado) · venc · prim (1ª parcela do 13º paga)
 *   var · fgts (vazio = estimar) · aniv (saque-aniversário) · dep · vez (vezes no seguro)
 *   s13, v13, a13, d13: salário, variáveis, admissão e dependentes do modo 13º
 *   ver: o tipo de saída simulado pelo "Ver esta conta" (tipo continua sendo o caso da pessoa)
 */

import { ligarCampoDinheiro } from '/js/campo-dinheiro.js';
import { lerEstado, escreverEstado, aoMudarEstado } from '/js/estado-url.js';
import { ligarCompartilhar } from '/js/compartilhar.js';
import { criarResultado } from '/js/resultado.js';
import { formatarReal } from '/js/dinheiro.js';
import { animar, encaixar, crescer, pulsar, semMovimento, DURACAO, CURVA } from '/js/animacao.js';
import { RESCISAO } from '/js/fiscal-2026.js';
import {
  TIPOS, calcularRescisao, calcularDecimo, compararSaidas, dinheiroNovo, somarMeses, lerData, formatarData, partes, diaDaSemana,
  anosCompletos,
} from './conta.js';

const $ = (s, raiz = document) => raiz.querySelector(s);
const $$ = (s, raiz = document) => [...raiz.querySelectorAll(s)];
const real = (v) => formatarReal(v, { centavos: false });
const realC = (v) => formatarReal(v);
const DIAS_SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const dataLonga = (dias) => `${DIAS_SEMANA[diaDaSemana(dias)]}, ${formatarData(dias)}`;
const dataCurta = (dias) => formatarData(dias).slice(0, 5);
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const extenso = (dias) => {
  const { a, m, d } = partes(dias);
  return `${d} de ${MESES[m - 1]} de ${a}`;
};
const dataISO = (dias) => {
  const { a, m, d } = partes(dias);
  return `${a}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
};

function hojeTexto() {
  const h = new Date();
  return `${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, '0')}-${String(h.getDate()).padStart(2, '0')}`;
}
const HOJE = lerData(hojeTexto());

const TIPOS_ESTADO = {
  modo: 'texto', tipo: 'texto', sal: 'numero', adm: 'texto', saida: 'texto', fim: 'texto', aviso: 'texto',
  venc: 'numero', prim: 'numero', var: 'numero', fgts: 'numero', aniv: 'numero', dep: 'numero', vez: 'numero',
  s13: 'numero', v13: 'numero', a13: 'texto', d13: 'numero', ver: 'texto',
};
const minusculo = (s) => s.charAt(0).toLowerCase() + s.slice(1);
const avisoPadrao = (tipo) => (tipo === 'pedido' ? 'trabalhado' : 'indenizado');
const pedeFim = (tipo) => Boolean(TIPOS[tipo]?.art479 || TIPOS[tipo]?.art480);

// ---- Campos
const dinheiro = {};
for (const id of ['salario', 'variaveis', 'fgts', 'salario13', 'variaveis13']) {
  dinheiro[id] = ligarCampoDinheiro($(`#${id}`), { aoMudar: () => atualizar() });
}
const campo = {
  admissao: $('#admissao'), saida: $('#saida'), fim: $('#fim-previsto'), dep: $('#dep'), dep13: $('#dep13'),
  admissao13: $('#admissao13'), primeira: $('#primeira'), aniversario: $('#aniversario'),
};
const escolhido = (nome) => $(`input[name="${nome}"]:checked`)?.value ?? null;
const marcar = (nome, valor) => {
  const r = $(`input[name="${nome}"][value="${valor}"]`);
  if (r) r.checked = true;
};
let primeiraTocada = false; // a pessoa mexeu na caixa da 1ª parcela: vale o que ela marcou

function inteiro(input, min, max, padrao) {
  const n = Math.round(Number(input.value));
  if (input.value.trim() === '' || !Number.isFinite(n)) return padrao;
  return Math.min(max, Math.max(min, n));
}

for (const input of [campo.admissao, campo.saida, campo.fim, campo.admissao13]) {
  input.addEventListener('input', () => atualizar());
  input.addEventListener('change', () => atualizar());
}
for (const input of [campo.dep, campo.dep13]) {
  input.addEventListener('input', () => atualizar());
  input.addEventListener('blur', () => {
    input.value = inteiro(input, 0, 10, 0);
    atualizar();
  });
}
for (const botao of $$('.passador-botao')) {
  botao.addEventListener('click', () => {
    const input = document.getElementById(botao.getAttribute('aria-controls'));
    input.value = Math.min(Number(input.max), Math.max(0, (Number(input.value) || 0) + Number(botao.dataset.passo)));
    atualizar();
  });
}
campo.primeira.addEventListener('change', () => {
  primeiraTocada = true;
  atualizar();
});
campo.aniversario.addEventListener('change', () => atualizar());
$('#campos').addEventListener('submit', (e) => e.preventDefault());
$('#campos').addEventListener('change', (e) => {
  const nome = e.target.name;
  if (nome === 'tipo') {
    tipoDaPessoa = null;
    montarAviso();
    atualizar({ mudouTipo: true });
  } else if (['aviso', 'vencidas', 'desde'].includes(nome)) atualizar();
});
for (const r of $$('input[name="vez"]')) r.addEventListener('change', () => atualizar());
for (const r of $$('input[name="modo"]')) {
  r.addEventListener('change', () => {
    levarSalario(modoAtual());
    trocarModo({ animar: true });
  });
}
$('#abrir-variaveis').addEventListener('click', () => {
  $('#ajustes').open = true;
  $('#variaveis').scrollIntoView({ behavior: semMovimento() ? 'auto' : 'smooth', block: 'center' });
  $('#variaveis').focus({ preventScroll: true });
});
$('#usar-90').addEventListener('click', () => {
  const adm = lerData(campo.admissao.value);
  if (adm == null) return;
  campo.fim.value = dataISO(adm + 89);
  atualizar();
});
$('#saida-hoje').addEventListener('click', () => {
  campo.saida.value = hojeTexto();
  atualizar();
});
$('#salario').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    campo.admissao.focus();
  }
});

// ---- Aviso prévio: as opções dependem do tipo de saída
const OPCOES_AVISO = {
  empresa: [
    { valor: 'indenizado', nome: 'Indenizado', ajuda: 'A empresa paga o aviso e você para de trabalhar já. É o mais comum.' },
    { valor: 'trabalhado', nome: 'Trabalhado', ajuda: 'Você trabalha os 30 dias (com 2 horas a menos por dia ou 7 dias de folga). Os dias a mais, 3 por ano de casa, são pagos.' },
  ],
  pedido: [
    { valor: 'trabalhado', nome: 'Vou cumprir', ajuda: 'Você trabalha os 30 dias do aviso e recebe por eles no salário.' },
    { valor: 'nao-cumprido', nome: 'Não vou cumprir', ajuda: 'Sair sem cumprir os 30 dias: a empresa pode descontar um salário.' },
    { valor: 'dispensado', nome: 'A empresa me liberou', ajuda: 'A empresa dispensou você de cumprir: não pode descontar nada.' },
  ],
};
let grupoAviso = null;
function montarAviso() {
  const tipo = escolhido('tipo');
  const info = TIPOS[tipo];
  const grupo = info?.aviso ? 'empresa' : tipo === 'pedido' ? 'pedido' : null;
  const fieldset = $('#campo-aviso');
  fieldset.hidden = !grupo;
  $('[data-num-vencidas]').textContent = grupo ? '5' : '4';
  if (grupo === grupoAviso) return;
  const anterior = escolhido('aviso');
  grupoAviso = grupo;
  if (!grupo) return;
  const opcoes = OPCOES_AVISO[grupo];
  $('#avisos-opcoes').replaceChildren(
    ...opcoes.map(({ valor, nome }) => {
      const label = document.createElement('label');
      label.className = 'chip';
      const input = document.createElement('input');
      input.type = 'radio';
      input.name = 'aviso';
      input.value = valor;
      input.setAttribute('aria-describedby', 'aviso-ajuda');
      const span = document.createElement('span');
      span.textContent = nome;
      label.append(input, span);
      return label;
    }),
  );
  marcar('aviso', opcoes.some((o) => o.valor === anterior) ? anterior : opcoes[0].valor);
}
function textoAjudaAviso() {
  const grupo = grupoAviso;
  if (!grupo) return;
  const op = OPCOES_AVISO[grupo].find((o) => o.valor === escolhido('aviso'));
  let texto = op?.ajuda ?? '';
  if (escolhido('tipo') === 'acordo' && escolhido('aviso') === 'indenizado') texto = 'A empresa paga o aviso e você para de trabalhar já. No acordo, ele vem pela metade.';
  $('#aviso-ajuda').textContent = texto;
}

// ---- Modo
const TITULOS = { rescisao: 'Quanto vou receber se sair do emprego?', decimo: 'Quanto vou receber de 13º?' };
const SUB_RESCISAO = $('#sub').textContent;
const SUB_DECIMO = 'Calculadora do 13º salário de 2026: as duas parcelas, o INSS e o imposto de renda, e quanto ainda falta cair.';
/** Ao trocar de modo, o salário (e a média de variáveis) já digitado vai junto se o outro estiver vazio. */
function levarSalario(modo) {
  const pares = modo === 'decimo' ? [['salario', 'salario13'], ['variaveis', 'variaveis13']] : [['salario13', 'salario'], ['variaveis13', 'variaveis']];
  for (const [de, para] of pares) if (!(dinheiro[para].valor > 0) && dinheiro[de].valor > 0) dinheiro[para].definir(dinheiro[de].valor);
  const [dDe, dPara] = modo === 'decimo' ? [campo.dep, campo.dep13] : [campo.dep13, campo.dep];
  if (!inteiro(dPara, 0, 10, 0) && inteiro(dDe, 0, 10, 0)) dPara.value = inteiro(dDe, 0, 10, 0);
}
function modoAtual() {
  return escolhido('modo') === 'decimo' ? 'decimo' : 'rescisao';
}
function trocarModo({ animar: comAnimacao = false } = {}) {
  const modo = modoAtual();
  for (const el of $$('[data-modo]')) {
    if (el.closest('.modos')) continue;
    el.hidden = el.dataset.modo !== modo || (el.id === 'comparar' && !temResultadoRescisao);
  }
  $('#resultado-rotulo').textContent = modo === 'decimo' ? 'Seu 13º, já com os descontos' : 'Cai na sua conta';
  $('#titulo').textContent = TITULOS[modo];
  $('#sub').textContent = modo === 'decimo' ? SUB_DECIMO : SUB_RESCISAO;
  resultado.limpar();
  ultimoValor = null;
  atualizar();
  if (comAnimacao) encaixar($(`.passos-form[data-modo="${modo}"]`));
}

// ---- Resultado
const raizResultado = $('#resultado');
const resultado = criarResultado(raizResultado);
// O anúncio do leitor de tela é desta página (uma vez, já com a frase certa).
raizResultado.querySelector('.so-leitor[aria-live]:not(#resultado-anuncio)')?.setAttribute('aria-live', 'off');
const anuncio = $('#resultado-anuncio');
let anunciarDepois;
function anunciar(texto) {
  clearTimeout(anunciarDepois);
  anunciarDepois = setTimeout(() => (anuncio.textContent = texto), 700);
}
const barraAcao = $('#barra-acao');
let temResultadoRescisao = false;
let ultimoValor = null;
let ultimoRescisao = null;
let ultimoDecimo = null;

function lerEntradasRescisao() {
  return {
    tipo: escolhido('tipo'),
    salario: dinheiro.salario.valor,
    variaveis: dinheiro.variaveis.valor ?? 0,
    admissao: campo.admissao.value,
    saida: campo.saida.value,
    fimPrevisto: campo.fim.value,
    aviso: escolhido('aviso'),
    vencidas: Number(escolhido('vencidas') ?? 0),
    saldoFgts: dinheiro.fgts.valor,
    saqueAniversario: campo.aniversario.checked,
    dependentes: inteiro(campo.dep, 0, 10, 0),
    vezSeguro: Number(escolhido('vez') ?? 1),
    recebeuPrimeira13: !$('#campo-primeira').hidden && campo.primeira.checked,
  };
}

/** Mostra a caixa da 1ª parcela do 13º quando a saída é de 30/11 a 31/12, marcada por padrão. */
function ajustarPrimeira(tipo, saida) {
  const s = lerData(saida);
  let mostrar = false;
  if (s != null && TIPOS[tipo]) {
    const { a } = partes(s);
    mostrar = s >= lerData(`${a}-11-30`);
  }
  const caixa = $('#campo-primeira');
  if (caixa.hidden && mostrar) {
    caixa.hidden = false;
    if (!primeiraTocada) campo.primeira.checked = true;
    encaixar(caixa);
  } else caixa.hidden = !mostrar;
}

const NOMES_CAMPOS = { tipo: 'como foi a saída', salario: 'o salário', admissao: 'a data em que entrou', saida: 'o último dia de trabalho', 'fim-previsto': 'a data em que o contrato acabaria' };

function faltando(e) {
  const lista = [];
  if (!e.tipo) lista.push('tipo');
  if (!(e.salario > 0)) lista.push('salario');
  if (lerData(e.admissao) == null) lista.push('admissao');
  if (lerData(e.saida) == null) lista.push('saida');
  if ((TIPOS[e.tipo]?.art479 || TIPOS[e.tipo]?.art480) && lerData(e.fimPrevisto) == null) lista.push('fim-previsto');
  return lista;
}
function juntar(itens) {
  if (itens.length <= 1) return itens.join('');
  return `${itens.slice(0, -1).join(', ')} e ${itens.at(-1)}`;
}

function mostrarErroDatas(texto) {
  const p = $('#datas-erro');
  p.hidden = !texto;
  p.textContent = texto || '';
  $('.datas').toggleAttribute('data-erro', Boolean(texto));
}

function atualizar({ mudouTipo = false } = {}) {
  if (modoAtual() === 'decimo') atualizarDecimo();
  else atualizarRescisao({ mudouTipo });
  salvarEstado();
}

function atualizarRescisao({ mudouTipo }) {
  const tipo = escolhido('tipo');
  $('#campo-fim-previsto').hidden = !(TIPOS[tipo]?.art479 || TIPOS[tipo]?.art480);
  ajustarPrimeira(tipo, campo.saida.value);
  textoAjudaAviso();
  const adm = lerData(campo.admissao.value);
  const sai = lerData(campo.saida.value);
  let anos = 2;
  if (adm != null && sai != null && sai >= adm) {
    anos = anosCompletos(adm, sai);
    $('#vencidas-ajuda').textContent = anos === 0
      ? 'Pelas datas, você ainda não fez 12 meses de casa: não tem férias vencidas.'
      : `A cada 12 meses de casa você ganha 30 dias de férias. Pelas datas, você fez ${anos === 1 ? '1 período' : `${anos} períodos`}: quantos ainda não tirou?`;
  }
  for (const r of $$('input[name="vencidas"]')) {
    r.disabled = Number(r.value) > anos;
    if (r.disabled && r.checked) marcar('vencidas', Math.min(2, anos));
  }
  $('#saida-dica').textContent = grupoAviso ? 'Com aviso trabalhado, o último dia do aviso.' : 'O último dia em que você trabalhou.';
  for (const [input, alvo] of [[campo.admissao, '#admissao-extenso'], [campo.saida, '#saida-extenso'], [campo.fim, '#fim-extenso']]) {
    const d = lerData(input.value);
    $(alvo).textContent = d == null ? '' : extenso(d);
  }
  const noventa = adm != null ? adm + 89 : null;
  $('#usar-90').hidden = noventa == null || campo.fim.value === dataISO(noventa);
  if (noventa != null) $('#usar-90').textContent = `Experiência de 90 dias: usar ${formatarData(noventa)}`;
  const e = lerEntradasRescisao();
  const falta = faltando(e);
  let erroDatas = '';
  if (adm != null && sai != null && sai < adm) erroDatas = 'O último dia de trabalho está antes da data em que você entrou. Confira as datas.';
  const fim = lerData(e.fimPrevisto);
  const comFim = !$('#campo-fim-previsto').hidden;
  if (!erroDatas && comFim && fim != null && sai != null && fim <= sai) erroDatas = 'A data combinada para o contrato acabar precisa ser depois do último dia de trabalho.';
  if (!erroDatas && comFim && fim != null && adm != null && fim > somarMeses(adm, 24)) erroDatas = 'Contrato com data para acabar dura no máximo 2 anos (CLT, art. 445). Confira a data combinada.';
  $('#fim-mais-90').hidden = !(comFim && fim != null && adm != null && fim - adm + 1 > 90 && !erroDatas);
  mostrarErroDatas(erroDatas);

  if (falta.length || erroDatas) {
    limparResultado(erroDatas ? 'Confira as datas para ver a conta.' : `Falta ${juntar(falta.map((f) => NOMES_CAMPOS[f]))}.`);
    return;
  }
  const r = calcularRescisao(e);
  if (r.erro) {
    limparResultado('Confira os dados para ver a conta.');
    return;
  }
  ultimoRescisao = r;
  desenharRescisao(r, { mudouTipo });
}

function limparResultado(mensagem) {
  resultado.limpar(mensagem);
  ultimoValor = null;
  barraAcao.hidden = true;
  if (modoAtual() === 'rescisao') {
    temResultadoRescisao = false;
    $('#comparar').hidden = true;
  }
  $('#avisos').replaceChildren();
}

function fraseRescisao(r) {
  if (r.liquido <= 0) return 'Nesta conta, os descontos levam tudo o que você teria a receber. Veja a lista abaixo.';
  if (r.prazo < HOJE) return `O prazo para pagar acabou em ${formatarData(r.prazo)}. Se a empresa não pagou, ela deve também uma multa de um salário.`;
  return `A empresa tem até ${dataLonga(r.prazo)} para pagar: ${RESCISAO.prazoPagamentoDias} dias corridos depois do fim do contrato.`;
}

function desenharRescisao(r, { mudouTipo }) {
  const frase = fraseRescisao(r);
  const novo = ultimoValor == null;
  resultado.mostrar({ valor: r.liquido, frase, passos: [] });
  ultimoValor = r.liquido;

  // FGTS
  const f = r.fgts;
  const est = f.estimado ? ' (estimado)' : '';
  let notaFgts;
  if (f.presoAniversario) notaFgts = `Só a multa: com o saque-aniversário, o saldo de ${real(f.baseMulta)}${est} fica preso na conta do FGTS.`;
  else if (f.taxaSaque === 0) notaFgts = `Neste tipo de saída não dá para sacar: o saldo de ${real(f.baseMulta)}${est} continua seu, na conta do FGTS.`;
  else if (f.taxaSaque < 1) notaFgts = `Saldo${est}: ${real(f.baseMulta)}. Você saca 80% dele (${real(f.saque - f.multa)}) + a multa de 20% (${real(f.multa)}) = ${real(f.saque)}. Dá o valor do saldo porque a multa cobre os 20% que ficam na conta do FGTS (${real(f.fica)}).`;
  else if (f.multa > 0) notaFgts = `Saldo de ${real(f.baseMulta)}${est} mais a multa de 40% (${real(f.multa)}), que a empresa deposita.`;
  else notaFgts = `O saldo de ${real(f.baseMulta)}${est}, sem multa neste tipo de saída.`;
  if (f.estimado && f.taxaSaque > 0) notaFgts += ' Sem os juros: o app FGTS mostra o valor certo.';
  $('#fgts-valor').textContent = f.taxaSaque === 0 ? 'Não saca' : real(f.saque);
  $('#fgts-nota').textContent = notaFgts;
  $('[data-bloco="fgts"]').toggleAttribute('data-apagado', f.saque <= 0);

  // Seguro-desemprego
  const s = r.seguro;
  let valorSeguro;
  let notaSeguro;
  if (!s.tipoDaDireito) {
    valorSeguro = 'Não tem';
    notaSeguro = {
      pedido: 'Quem pede demissão não tem direito.',
      acordo: 'O acordo não dá direito ao seguro (art. 484-A, §2º).',
      'justa-causa': 'A justa causa tira o direito ao seguro.',
      'fim-contrato': 'O fim do contrato na data combinada não dá direito.',
      'antecipada-empregado': 'Quem encerra o contrato não tem direito.',
    }[r.tipo];
  } else if (s.parcelas === 0) {
    valorSeguro = 'Ainda não';
    const regra = { 1: 'Na 1ª vez, precisa de 12 meses de carteira nos últimos 18', 2: 'Na 2ª vez, precisa de 9 meses de carteira nos últimos 12', 3: 'Precisa ter trabalhado com carteira nos 6 meses antes da saída' }[s.vez];
    notaSeguro = `${regra}. Neste emprego, a conta achou ${s.meses} ${s.meses === 1 ? 'mês' : 'meses'}; outros empregos nesse tempo também contam.`;
  } else {
    valorSeguro = `${s.parcelas} × ${realC(s.parcela)}`;
    notaSeguro = `${real(s.total)} no total. Peça entre ${formatarData(s.pedirDe)} e ${formatarData(s.pedirAte)}, no app Carteira de Trabalho Digital ou no gov.br.`;
  }
  $('#seguro-valor').textContent = valorSeguro;
  $('#seguro-nota').textContent = notaSeguro;
  $('[data-bloco="seguro"]').toggleAttribute('data-apagado', !(s.parcelas > 0));

  desenharAvisos(r);
  desenharSimulacao();
  desenharVerbas([...r.verbas.map((v) => ({ ...v, sinal: '+' })), ...r.descontos.map((d) => ({ ...d, sinal: '−' }))], r.liquido);

  $('#barra-resumo').textContent = r.liquido > 0 ? `Cai na conta: ${real(r.liquido)} · até ${dataCurta(r.prazo)}` : `Cai na conta: ${real(0)}`;
  barraAcao.hidden = false;
  const primeiroResultado = !temResultadoRescisao;
  temResultadoRescisao = true;
  $('#comparar').hidden = false;
  desenharComparacao(r, { entrar: primeiroResultado });
  if (novo) encaixar($('.so-com-resultado', raizResultado));
  else if (mudouTipo) for (const b of $$('.bloco', raizResultado)) pulsar(b);

  const seguroFala = s.parcelas > 0 ? ` Seguro-desemprego: ${s.parcelas} parcelas de ${real(s.parcela)}.` : '';
  anunciar(`Cai na sua conta: ${real(r.liquido)}. ${frase} FGTS para sacar: ${f.taxaSaque === 0 ? 'não saca' : real(f.saque)}.${seguroFala}`);
}

const TEXTO_AVISO = {
  art480: (a) => `Quem encerra antes o contrato de experiência pode ter que pagar o prejuízo que causou à empresa, até ${real(a.valor)} (metade do que ganharia até o fim, CLT, art. 480). Só se a empresa provar o prejuízo; a conta não desconta.`,
  negativo: (a) => `Os descontos passam do que você tem a receber em ${real(a.valor)}. Na rescisão, a empresa não pode cobrar essa diferença.`,
  'abaixo-minimo': () => 'O salário ficou abaixo do mínimo de 2026 (R$ 1.621). Confira se digitou o número inteiro, como 2.500 ou 2500.',
};
function desenharAvisos(r) {
  const itens = r.avisos.map((a) => TEXTO_AVISO[a.id]?.(a)).filter(Boolean);
  if (r.verbas.some((v) => v.nome.includes('em dobro'))) itens.push('Férias que passaram do prazo de 12 meses para tirar são pagas em dobro (CLT, art. 137). Se você tirou e a empresa não registrou, confira com ela.');
  if (r.tipo === 'justa-causa') itens.push('Não concorda com a justa causa? Ela precisa de motivo grave e comprovado. Procure o sindicato ou um advogado trabalhista: se for revertida, você recebe como demissão sem justa causa.');
  $('#avisos').replaceChildren(
    ...itens.map((t) => {
      const li = document.createElement('li');
      li.textContent = t;
      return li;
    }),
  );
}

function desenharVerbas(itens, total) {
  $('#verbas').replaceChildren(
    ...itens.map((v) => {
      const li = document.createElement('li');
      li.className = v.sinal === '−' ? 'verba verba-desconto' : 'verba';
      const linha = document.createElement('p');
      linha.className = 'verba-linha';
      const nome = document.createElement('span');
      nome.className = 'verba-nome';
      nome.textContent = v.nome;
      const valor = document.createElement('span');
      valor.className = 'verba-valor';
      valor.textContent = `${v.sinal === '−' ? '− ' : ''}${realC(v.valor)}`;
      linha.append(nome, ' ', valor);
      const explica = document.createElement('p');
      explica.className = 'verba-explica';
      explica.textContent = v.explica + (v.tributo === 'isento' ? ' Sem INSS e sem imposto de renda.' : '');
      li.append(linha, explica);
      return li;
    }),
  );
  $('#verbas-total').textContent = realC(total);
}

// ---- "E se?": tipos de saída lado a lado
const EXPERIENCIA = ['fim-contrato', 'antecipada-empresa', 'antecipada-empregado'];
function desenharComparacao(r, { entrar }) {
  const e = lerEntradasRescisao();
  const tipos = EXPERIENCIA.includes(r.tipo) ? EXPERIENCIA : ['pedido', 'acordo', 'sem-justa-causa'];
  const itens = compararSaidas(e, tipos).filter((x) => !x.erro).sort((a, b) => b.novo - a.novo);
  if (!itens.length) return;
  const lista = $('#comparar-lista');
  const maior = Math.max(...itens.map((x) => x.novo), 1);
  const fgtsIgual = `O FGTS de antes da saída é o mesmo em todos: ${real(r.fgts.saldoAntes)}${r.fgts.estimado ? ' (estimado)' : ''}. O que muda é o depósito de 8% sobre o que a rescisão paga (o aviso indenizado entra só em alguns) e quanto dá para sacar.`;
  $('#comparar-nota').textContent = `${fgtsIgual} ${EXPERIENCIA.includes(r.tipo)
    ? 'Quem encerra antes, a empresa ou você, muda a conta. Se o contrato tem cláusula de aviso prévio, as regras mudam: confira o contrato.'
    : 'Ser mandado embora e fazer acordo dependem da empresa. A conta não é conselho para pedir demissão ou não: pese também o emprego novo, a saúde e o tempo até achar outro trabalho.'}`;

  // FLIP: guarda onde cada cartão estava, reordena e anima do lugar antigo até o novo.
  const antes = new Map($$('.saida', lista).map((el) => [el.dataset.tipo, el.getBoundingClientRect()]));
  const atual = r.tipo;
  const novoAtual = dinheiroNovo(r);

  const cartoes = itens.map(({ tipo, r: rr, novo }) => {
    let li = $(`.saida[data-tipo="${tipo}"]`, lista);
    if (!li) li = criarCartao(tipo);
    const info = TIPOS[tipo];
    $('.saida-nome', li).textContent = info.curto;
    $('.saida-como', li).textContent = tipo === 'pedido' ? 'Pedido de demissão, cumprindo o aviso' : info.aviso ? `${info.nome}, com aviso indenizado` : info.nome;
    $('.saida-valor', li).textContent = real(novo);
    $('[data-parte="conta"] dd', li).textContent = real(rr.liquido);
    $('[data-parte="multa"] dd', li).textContent = rr.fgts.multa > 0 ? real(rr.fgts.multa) : 'não tem';
    $('[data-parte="seguro"] dd', li).textContent = rr.seguro.parcelas > 0 ? `${rr.seguro.parcelas} × ${realC(rr.seguro.parcela)}` : 'não tem';
    const fgts = rr.fgts;
    $('.saida-fgts', li).textContent = fgts.taxaSaque === 0 || fgts.presoAniversario
      ? `Não saca o FGTS: ${real(fgts.baseMulta)} ficam guardados na conta do FGTS.`
      : `E libera o saque do FGTS que já é seu: ${real(fgts.saque - fgts.multa)}${fgts.taxaSaque < 1 ? ' (80% do saldo)' : ''}.`;
    const dif = novo - novoAtual;
    const eh = tipo === atual;
    li.toggleAttribute('data-atual', eh);
    const selo = $('.saida-selo', li);
    selo.hidden = !eh;
    selo.textContent = tipoDaPessoa ? 'Na tela' : 'O seu caso';
    const ref = tipoDaPessoa ? 'a conta na tela' : 'o seu caso';
    const comparacao = $('.saida-dif', li);
    comparacao.textContent = eh ? (tipoDaPessoa ? 'É a simulação que está na tela.' : 'É o seu caso, com os dados de cima.') : Math.abs(dif) < 1 ? `O mesmo que ${ref}.` : `${real(Math.abs(dif))} a ${dif > 0 ? 'mais' : 'menos'} que ${ref}.`;
    comparacao.toggleAttribute('data-mais', !eh && dif >= 1);
    $('.saida-ver', li).hidden = eh;
    crescer($('.saida-barra-cheia', li), novo / maior);
    return li;
  });
  lista.replaceChildren(...cartoes);
  for (const li of $$('.saida', lista)) li.hidden = false;
  for (const el of lista.children) if (!itens.some((x) => x.tipo === el.dataset.tipo)) el.remove();

  if (entrar) {
    cartoes.forEach((li, i) => encaixar(li, { atraso: i * 70 }));
    return;
  }
  if (semMovimento()) return;
  for (const li of cartoes) {
    const de = antes.get(li.dataset.tipo);
    if (!de) {
      encaixar(li);
      continue;
    }
    const para = li.getBoundingClientRect();
    const dx = de.left - para.left;
    const dy = de.top - para.top;
    if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
      animar(li, [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duracao: DURACAO.lenta, curva: CURVA.encaixe });
    }
  }
}

function criarCartao(tipo) {
  const li = document.createElement('li');
  li.className = 'saida';
  li.dataset.tipo = tipo;
  const id = `saida-${tipo}`;
  li.innerHTML = `
    <p class="saida-topo"><span class="saida-nome" id="${id}"></span> <span class="selo saida-selo" hidden>O seu caso</span></p>
    <p class="saida-como"></p>
    <p class="saida-valor-linha"><span class="saida-rotulo">Dinheiro novo</span> <strong class="saida-valor"></strong></p>
    <div class="saida-barra" aria-hidden="true"><div class="saida-barra-cheia"></div></div>
    <dl class="saida-partes">
      <div data-parte="conta"><dt>Na conta</dt><dd></dd></div>
      <div data-parte="multa"><dt>Multa do FGTS</dt><dd></dd></div>
      <div data-parte="seguro"><dt>Seguro</dt><dd></dd></div>
    </dl>
    <p class="saida-fgts"></p>
    <p class="saida-dif"></p>
    <button type="button" class="botao botao-secundario botao-pequeno saida-ver" aria-describedby="${id}">Ver esta conta</button>`;
  $('.saida-ver', li).addEventListener('click', () => simular(tipo));
  return li;
}
raizResultado.tabIndex = -1;

// "Ver esta conta": mostra a conta de outro tipo de saída, com uma faixa que diz que é simulação e
// leva de volta ao caso da pessoa. Ver a simulação cria uma entrada no histórico (o voltar do
// navegador desfaz) e o link leva tipo = o caso da pessoa e ver = o tipo simulado.
let tipoDaPessoa = null;
let avisoDaPessoa = null;
function simular(tipo) {
  if (!tipoDaPessoa) {
    tipoDaPessoa = escolhido('tipo');
    avisoDaPessoa = $('#campo-aviso').hidden ? null : escolhido('aviso');
    history.pushState({ simulacao: true }, '', location.href);
  }
  trocarTipo(tipo, avisoPadrao(tipo));
  irParaResultado();
}
function trocarTipo(tipo, aviso) {
  marcar('tipo', tipo);
  montarAviso();
  if (aviso) marcar('aviso', aviso);
  atualizar({ mudouTipo: true });
}
function irParaResultado() {
  const comportamento = semMovimento() ? 'auto' : 'smooth';
  if (matchMedia('(min-width: 900px)').matches) {
    $('.area-saida').scrollTo({ top: 0, behavior: comportamento });
    if (raizResultado.getBoundingClientRect().top < 0) window.scrollTo({ top: 0, behavior: comportamento });
  } else raizResultado.scrollIntoView({ behavior: comportamento, block: 'start' });
  raizResultado.focus({ preventScroll: true });
}
function desenharSimulacao() {
  const faixa = $('#simulacao');
  const tipo = escolhido('tipo');
  if (!tipoDaPessoa || tipoDaPessoa === tipo) {
    tipoDaPessoa = null;
    faixa.hidden = true;
    return;
  }
  $('#simulacao-texto').textContent = `Simulação: ${minusculo(TIPOS[tipo].nome)}. O seu caso: ${minusculo(TIPOS[tipoDaPessoa].nome)}.`;
  faixa.hidden = false;
}
let voltandoAoCaso = false;
$('#simulacao-voltar').addEventListener('click', () => {
  if (history.state?.simulacao) {
    voltandoAoCaso = true;
    history.back(); // o hashchange põe o caso da pessoa de volta
    return;
  }
  const tipo = tipoDaPessoa;
  tipoDaPessoa = null;
  trocarTipo(tipo, avisoDaPessoa);
  irParaResultado();
});

// ---- Só o 13º
function atualizarDecimo() {
  const salario = dinheiro.salario13.valor;
  const desde = escolhido('desde');
  $('#campo-admissao13').hidden = desde !== 'ano';
  if (!(salario > 0)) {
    limparResultado('Ponha o salário para ver o 13º.');
    return;
  }
  const admissao = desde === 'ano' ? campo.admissao13.value : null;
  if (desde === 'ano' && lerData(admissao) == null) {
    limparResultado('Falta a data em que você entrou na empresa.');
    return;
  }
  const r = calcularDecimo({ salario, variaveis: dinheiro.variaveis13.valor ?? 0, admissao, ano: 2026, dependentes: inteiro(campo.dep13, 0, 10, 0) });
  ultimoDecimo = r;
  const novo = ultimoValor == null;
  const domingo = diaDaSemana(r.datas.segunda) === 0;
  const passouPrimeira = HOJE > r.datas.primeira;
  let rotulo = 'Seu 13º, já com os descontos';
  let valor = r.liquido;
  let frase = `Em duas parcelas: ${real(r.primeira)} até ${formatarData(r.datas.primeira)} e ${real(r.segunda)} até ${formatarData(r.datas.segunda)}.`;
  if (passouPrimeira && HOJE <= r.datas.segunda) {
    rotulo = 'Falta cair: a 2ª parcela do 13º';
    valor = r.segunda;
    frase = `Até ${formatarData(r.datas.segunda)}, já sem INSS e imposto de renda. A 1ª parcela (${real(r.primeira)}) já devia ter caído até ${formatarData(r.datas.primeira)}. O 13º todo dá ${real(r.liquido)}.`;
  } else if (!passouPrimeira) {
    rotulo = 'A 1ª parcela do 13º';
    valor = r.primeira;
    frase = `Até ${formatarData(r.datas.primeira)}, sem desconto. A 2ª, ${real(r.segunda)}, sai até ${formatarData(r.datas.segunda)}. O 13º todo dá ${real(r.liquido)}.`;
  }
  if (domingo) frase += ` Como ${dataCurta(r.datas.segunda)} cai num domingo, a empresa costuma pagar antes, na sexta, ${dataCurta(r.datas.segunda - 2)}.`;
  $('#resultado-rotulo').textContent = rotulo;
  resultado.mostrar({ valor, frase, passos: [] });
  ultimoValor = valor;
  $('#data-primeira').textContent = dataCurta(r.datas.primeira);
  $('#data-segunda').textContent = dataCurta(r.datas.segunda);
  $('#primeira-valor').textContent = realC(r.primeira);
  $('#segunda-valor').textContent = realC(r.segunda);
  $('#segunda-nota').textContent = r.inss + r.ir > 0 ? `O resto, menos ${realC(r.inss + r.ir)} de INSS e imposto de renda.` : 'O resto, sem desconto.';
  const avosTexto = r.avos === 12 ? '12/12: o ano inteiro.' : `${r.avos}/12: cada mês com 15 dias ou mais de trabalho em 2026.`;
  const ir = r.irDetalhe;
  const explicaIr = r.ir > 0
    ? `Calculado à parte do salário. A redução de 2026 tirou ${realC(ir.reducao)}.`
    : ir.impostoTabela > 0 ? 'A redução de 2026 zerou o imposto: quem ganha até R$ 5 mil não paga.' : 'Fica abaixo da faixa de imposto.';
  desenharVerbas([
    { nome: '13º salário', explica: avosTexto + (r.remuneracao > salario ? ' Com a média de variáveis.' : ''), valor: r.bruto, sinal: '+' },
    { nome: 'INSS sobre o 13º', explica: 'Pela tabela de 2026, só sobre o 13º.', valor: r.inss, sinal: '−' },
    { nome: 'Imposto de renda sobre o 13º', explica: explicaIr, valor: r.ir, sinal: '−' },
  ], r.liquido);
  $('#avisos').replaceChildren();
  $('#barra-resumo').textContent = `2ª parcela: ${real(r.segunda)} · 13º todo: ${real(r.liquido)}`;
  barraAcao.hidden = false;
  if (novo) encaixar($('.so-com-resultado', raizResultado));
  anunciar(`${rotulo}: ${real(valor)}. ${frase}`);
}

// ---- Estado no link
function salvarEstado() {
  if (montando) return;
  const decimo = modoAtual() === 'decimo';
  const tipoNaTela = escolhido('tipo');
  const tipo = tipoDaPessoa || tipoNaTela;
  const aviso = tipoDaPessoa ? avisoDaPessoa : $('#campo-aviso').hidden ? null : escolhido('aviso');
  const primeiraVisivel = !$('#campo-primeira').hidden;
  escreverEstado({
    modo: decimo ? '13' : null,
    tipo,
    ver: tipoDaPessoa ? tipoNaTela : null,
    sal: dinheiro.salario.valor,
    adm: campo.admissao.value || null,
    saida: campo.saida.value || null,
    fim: pedeFim(tipo) || pedeFim(tipoNaTela) ? campo.fim.value || null : null,
    aviso: aviso && aviso !== avisoPadrao(tipo) ? aviso : null,
    venc: Number(escolhido('vencidas')) || null,
    prim: primeiraVisivel && primeiraTocada && !campo.primeira.checked ? 0 : null,
    var: dinheiro.variaveis.valor || null,
    fgts: dinheiro.fgts.valor,
    aniv: campo.aniversario.checked ? 1 : null,
    dep: inteiro(campo.dep, 0, 10, 0) || null,
    vez: Number(escolhido('vez')) > 1 ? Number(escolhido('vez')) : null,
    s13: dinheiro.salario13.valor,
    v13: dinheiro.variaveis13.valor || null,
    a13: escolhido('desde') === 'ano' ? campo.admissao13.value || null : null,
    d13: inteiro(campo.dep13, 0, 10, 0) || null,
  });
}

let montando = true;
function aplicarEstado(s) {
  marcar('modo', s.modo === '13' ? 'decimo' : 'rescisao');
  const ver = s.ver && TIPOS[s.ver] && s.tipo && TIPOS[s.tipo] && s.ver !== s.tipo ? s.ver : null;
  tipoDaPessoa = ver ? s.tipo : null;
  avisoDaPessoa = ver ? s.aviso ?? avisoPadrao(s.tipo) : null;
  if (s.tipo && TIPOS[s.tipo]) marcar('tipo', ver || s.tipo);
  if (s.sal != null) dinheiro.salario.definir(s.sal);
  if (s.adm && lerData(s.adm) != null) campo.admissao.value = s.adm;
  if (s.saida && lerData(s.saida) != null) campo.saida.value = s.saida;
  if (s.fim && lerData(s.fim) != null) campo.fim.value = s.fim;
  montarAviso();
  if (ver) marcar('aviso', avisoPadrao(ver));
  else if (s.aviso) marcar('aviso', s.aviso);
  if (s.venc != null) marcar('vencidas', Math.min(2, Math.max(0, s.venc)));
  if (s.prim === 0) {
    primeiraTocada = true;
    campo.primeira.checked = false;
  }
  if (s.var != null) dinheiro.variaveis.definir(s.var);
  if (s.fgts != null) dinheiro.fgts.definir(s.fgts);
  campo.aniversario.checked = s.aniv === 1;
  if (s.dep != null) campo.dep.value = Math.min(10, Math.max(0, s.dep));
  if (s.vez != null) marcar('vez', Math.min(3, Math.max(1, s.vez)));
  if (s.s13 != null) dinheiro.salario13.definir(s.s13);
  if (s.v13 != null) dinheiro.variaveis13.definir(s.v13);
  if (s.a13 && lerData(s.a13) != null) {
    marcar('desde', 'ano');
    campo.admissao13.value = s.a13;
  }
  if (s.d13 != null) campo.dep13.value = Math.min(10, Math.max(0, s.d13));
  if (s.adm || s.sal != null || s.fim || s.var != null || s.fgts != null || s.dep || s.vez) {
    if (s.var != null || s.fgts != null || s.dep || s.vez || s.aniv) $('#ajustes').open = true;
  }
}

aplicarEstado(lerEstado(TIPOS_ESTADO));
montando = false;
trocarModo();
aoMudarEstado((s) => {
  montando = true;
  aplicarEstado(s);
  montando = false;
  trocarModo();
  if (voltandoAoCaso) irParaResultado();
  voltandoAoCaso = false;
}, TIPOS_ESTADO);

// ---- Ações
for (const botao of $$('[data-acao="compartilhar"]')) {
  ligarCompartilhar(botao, {
    titulo: 'Quanto vou receber se sair do emprego?',
    texto: () => {
      if (modoAtual() === 'decimo' && ultimoDecimo) return `Meu 13º de 2026 dá ${real(ultimoDecimo.liquido)} já com os descontos. Veja a conta:`;
      if (ultimoRescisao) {
        const r = ultimoRescisao;
        const fgts = r.fgts.saque > 0 ? `, mais ${real(r.fgts.saque)} de FGTS` : '';
        return `Minha rescisão, ${minusculo(TIPOS[r.tipo].nome)}: caem ${real(r.liquido)} na conta${fgts}. Veja a conta:`;
      }
      return '';
    },
  });
}
for (const link of $$('[data-acao="comparar"]')) {
  link.addEventListener('click', (e) => {
    e.preventDefault();
    const alvo = $('#comparar');
    if (alvo.hidden) return;
    alvo.scrollIntoView({ behavior: semMovimento() ? 'auto' : 'smooth', block: 'start' });
    $('#comparar-titulo').focus({ preventScroll: true });
  });
}
