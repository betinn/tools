/**
 * mei.js: a página /mei. As contas ficam em mei-contas.js (sem DOM, testadas).
 * Estado no fragmento: #a=servicos&m=6500 (e, se ajustado, ab=2&f=58000)
 *   a: atividade; m: quanto fatura num mês comum; ab: mês de abertura em 2026
 *   (0 ou ausente = antes, -1 = ainda vai abrir); f: o que já entrou em 2026.
 */

import { ANO } from '/js/fiscal-2026.js';
import { formatarReal, formatarPorcentagem } from '/js/dinheiro.js';
import { ligarCampoDinheiro } from '/js/campo-dinheiro.js';
import { lerEstado, escreverEstado, aoMudarEstado } from '/js/estado-url.js';
import { ligarCompartilhar } from '/js/compartilhar.js';
import { crescer, contar, encaixar } from '/js/animacao.js';
import {
  ATIVIDADES, MESES, custoMei, projecaoMei, meiOuMe, gerarIcs, linkGoogleAgenda, primeiroDas, diaUtil,
} from './mei-contas.js';

const $ = (s) => document.querySelector(s);
const real = (v) => formatarReal(v);
const inteiro = (v) => formatarReal(v, { centavos: false });
const pct = (v) => formatarPorcentagem(v, { casas: 0 });
const mil = (v) => (v % 1000 === 0 ? `R$ ${v / 1000} mil` : inteiro(v));
const TIPOS = { a: 'texto', m: 'numero', ab: 'numero', f: 'numero' };
const hoje = new Date();
const NO_ANO = hoje.getFullYear() === ANO;
const MES_HOJE = NO_ANO ? hoje.getMonth() + 1 : hoje.getFullYear() > ANO ? 12 : 1;
const ANDROID = navigator.userAgentData?.platform === 'Android' || /Android/i.test(navigator.userAgent);
// Em novembro e dezembro a conta só fica certa com o que já entrou no ano: o campo sai de "Ajustar
// detalhes" e fica à vista, logo abaixo do faturamento do mês. Nos outros meses, continua lá dentro.
const FIM_DO_ANO = MES_HOJE >= 11;
if (FIM_DO_ANO) $('#mensal').closest('.campo').after($('#campo-faturado'));

// Valores em reais inteiros: "3.000" é três mil, e não R$ 3,00. Vírgula e centavos são ignorados.
const ligar = (id) => {
  const input = $(id);
  let centavos = false;
  let antes = '';
  input.addEventListener('beforeinput', (ev) => {
    antes = input.value;
    if (ev.inputType.startsWith('delete') || input.selectionStart < input.value.length) centavos = false;
    if (ev.data && ev.data.includes(',')) centavos = true;
  });
  input.addEventListener('input', (ev) => {
    if (centavos && ev.inputType?.startsWith('insert')) input.value = antes; // roda antes da máscara
  });
  input.addEventListener('focus', () => (centavos = false));
  return ligarCampoDinheiro(input, { centavos: false, aoMudar: calcular });
};
const campos = { mensal: ligar('#mensal'), faturado: ligar('#faturado') };
const radio = () => document.querySelector('input[name="atividade"]:checked');

// Meses que ainda não chegaram não servem como abertura.
document.querySelectorAll('#abertura option').forEach((o) => {
  if (Number(o.value) > MES_HOJE) o.disabled = true;
});

function lerTela() {
  const ab = Number($('#abertura').value);
  return {
    atividade: radio()?.value ?? null,
    mensal: campos.mensal.valor,
    faturado: ab === -1 ? null : campos.faturado.valor,
    ab,
    novo: ab === -1,
    mesAbertura: ab > 0 ? ab : null,
  };
}

/**
 * Põe na tela o estado do link. Na montagem (completo = false), o que não vem no link fica como
 * está: a pessoa pode ter marcado algo antes de o script carregar. Quando o link muda depois
 * (completo = true), ele manda em tudo.
 */
function aplicarEstado(e, completo = false) {
  if (ATIVIDADES[e.a]) {
    const r = document.querySelector(`input[name="atividade"][value="${e.a}"]`);
    if (r) r.checked = true;
  } else if (completo && radio()) radio().checked = false;
  const ab = Number.isInteger(e.ab) && e.ab >= -1 && e.ab <= MES_HOJE ? e.ab : null;
  if (ab != null) $('#abertura').value = String(ab);
  else if (completo) $('#abertura').value = '0';
  if (ab || (e.f != null && !FIM_DO_ANO)) $('#ajustes').open = true; // veio ajustado: mostra o que está valendo
  if (e.m != null || completo) campos.mensal.definir(e.m ?? null);
  if (e.f != null || completo) campos.faturado.definir(e.f ?? null);
}

/* ---- A resposta --------------------------------------------------------------------------------- */
const EXPLICA = { inss: 'INSS (a sua aposentadoria)', icms: 'imposto do estado (ICMS)', iss: 'imposto da prefeitura (ISS)' };
let dasAtual = null;
let googleDas = '';
let inicioDas = null;

function desenharDas(e) {
  const el = $('#das-numero');
  if (!e.atividade) {
    dasAtual = null;
    el.textContent = 'R$ 82 a R$ 87';
    $('#das-partes').textContent = 'INSS (a sua aposentadoria) mais o imposto do estado (ICMS) ou da prefeitura (ISS), conforme a atividade. Paga todo mês, mesmo sem faturar.';
    return;
  }
  const c = custoMei(e.atividade, { mesAbertura: e.mesAbertura });
  const de = dasAtual;
  dasAtual = c.mensal;
  if (de == null) encaixar(el);
  contar({ de: de ?? c.mensal, para: c.mensal, aoPasso: (v) => (el.textContent = real(v)) });
  $('#das-partes').textContent =
    `${c.partes.map((p) => `${EXPLICA[p.chave]} ${real(p.valor)}`).join(' + ')}. Paga todo mês, mesmo sem faturar.`;
}

/**
 * A frase do limite diz sempre quanto falta (ou quanto passa) em reais.
 *   até 70%: folga; de 70% a 95%: atenção; de 95% a 100%: quase no limite; acima: passa.
 */
function fraseLimite(p, e) {
  const lim = e.novo ? `${mil(p.limite)} por ano` : mil(p.limite);
  const noAno = e.novo ? 'nos 12 meses' : 'no ano';
  if (p.jaPassou) return `Você já passou do limite de ${lim} em ${inteiro(e.faturado - p.limite)}.`;
  if (p.falta >= 0) {
    if (p.faixa === 'folga') return `Folga: faltam ${inteiro(p.falta)} para o limite ${noAno}.`;
    if (p.fracao <= 0.95) return `Atenção: perto do limite; faltam ${inteiro(p.falta)} ${noAno}.`;
    return `Atenção: quase no limite; faltam só ${inteiro(p.falta)} ${noAno}.`;
  }
  const quando = !p.mesPassa ? '' : e.novo ? `, a partir do ${p.mesPassa}º mês` : `, a partir de ${MESES[p.mesPassa - 1]}`;
  return p.faixa === 'ate-20'
    ? `Passa do limite de ${lim} em ${inteiro(-p.falta)} ${noAno}${quando}, ainda dentro da tolerância de 20%.`
    : `Passa do limite de ${lim} em ${inteiro(-p.falta)} ${noAno}${quando}, mais de 20% acima.`;
}

function resumoAjustes(e) {
  const quando = e.novo ? 'Ainda vou abrir' : e.mesAbertura ? `Aberto em ${MESES[e.mesAbertura - 1]} de ${ANO}` : `Aberto antes de ${ANO}`;
  const entrou = !FIM_DO_ANO && e.faturado != null ? `, ${inteiro(e.faturado)} já recebidos` : '';
  return quando + entrou;
}

function premissa(e, p) {
  const quando = e.novo ? 'para quem ainda vai abrir' : e.mesAbertura ? `para MEI aberto em ${MESES[e.mesAbertura - 1]} de ${ANO}` : `para MEI aberto antes de ${ANO}`;
  const media = p?.estimouMensal ? `, com a média de ${inteiro(p.mensal)} por mês do que já entrou` : '';
  return `Conta ${quando}${media}.`;
}

function desenharLimite(e, p) {
  const frase = $('#limite-frase');
  const termo = $('#termo');
  if (!p) {
    frase.textContent = e.atividade ? 'Diga quanto fatura por mês para ver se cabe no limite.' : 'Escolha o que você faz e quanto fatura por mês.';
    frase.dataset.faixa = '';
    $('#premissa').hidden = true;
    termo.hidden = true;
    $('#se-passar').replaceChildren();
    $('#me-linha').hidden = true;
    return;
  }
  const faixa = p.jaPassou ? 'acima-20' : p.faixa;
  frase.textContent = fraseLimite(p, e);
  frase.dataset.faixa = faixa;
  $('#premissa-texto').textContent = premissa(e, p);
  $('#premissa').hidden = false;

  termo.hidden = false;
  termo.dataset.faixa = faixa;
  crescer($('#termo-cheio'), p.projetado / (p.limite * 1.3)); // o trilho vai até 130% do limite
  $('#termo-legenda').textContent =
    `${e.novo ? 'Em 12 meses' : `No ano de ${ANO}`}: ${inteiro(p.projetado)}, ${pct(p.fracao)} do limite de ${inteiro(p.limite)}. A segunda linha marca a tolerância de 20% (${inteiro(p.comTolerancia)}).`;

  const desde = e.mesAbertura ? 'a abertura' : '1º de janeiro';
  const itens = [
    `Até 20% acima (até ${inteiro(p.comTolerancia)}): termina o ano como MEI, paga imposto só sobre o que passou, sem multa, e vira microempresa (ME) em janeiro.`,
    `Mais de 20% acima: deixa de ser MEI desde ${desde} e paga como microempresa sobre tudo, com juros e multa.`,
  ];
  $('#se-passar').replaceChildren(...itens.map((t) => Object.assign(document.createElement('p'), { textContent: t })));

  const me = faixa !== 'folga' && e.atividade ? meiOuMe({ atividade: e.atividade, mensal: p.mensal }) : null;
  $('#me-linha').hidden = !me;
  if (me) $('#me-linha').textContent = `Como microempresa, o imposto ficaria em cerca de ${inteiro(me.me)} por mês, mais o contador, contra ${real(me.mei)} do MEI.`;
}

const diaSemana = (d) => d.toLocaleDateString('pt-BR', { weekday: 'long' }).replace('-feira', '');
const dataLonga = (d) => d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' });

function desenharData(e) {
  inicioDas = primeiroDas({ hoje, mesAbertura: e.mesAbertura, novo: e.novo });
  const util = diaUtil(inicioDas);
  $('#das-proximo').textContent =
    `${e.novo ? 'Primeiro DAS, se abrir agora' : 'Próximo DAS'}: ${diaSemana(util)}, ${dataLonga(util)}` +
    (util > inicioDas ? ` (o dia 20 cai num ${diaSemana(inicioDas)}).` : '.');
  const opcoes = { hoje, atividade: e.atividade, inicioDas };
  googleDas = linkGoogleAgenda('das', opcoes);
  $('#google-dasn').href = linkGoogleAgenda('dasn', opcoes);
}

function calcular() {
  const e = lerTela();
  $('#campo-faturado').hidden = e.novo;
  $('#ajustes-resumo').textContent = resumoAjustes(e);
  desenharDas(e);
  const p = projecaoMei({ mensal: e.mensal, mesAbertura: e.mesAbertura, novo: e.novo, faturado: e.faturado, mesHoje: MES_HOJE });
  desenharLimite(e, p);
  desenharData(e);
  $('#compartilhar').hidden = !(e.atividade && p);
  escreverEstado({ a: e.atividade, m: e.mensal, ab: e.ab || null, f: e.faturado });
}

/* ---- Botões ------------------------------------------------------------------------------------- */
$('#entradas').addEventListener('submit', (ev) => ev.preventDefault());
document.querySelectorAll('input[name="atividade"]').forEach((r) => r.addEventListener('change', calcular));
$('#abertura').addEventListener('change', calcular);
// A linha da premissa ("Conta para MEI aberto antes de 2026.") abre "Ajustar detalhes".
$('#abrir-ajustes').addEventListener('click', () => {
  $('#ajustes').open = true;
  $('#abertura').focus({ preventScroll: true });
  $('#ajustes').scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
});

// Pôr o DAS na agenda: no Android, o Google Agenda (o .ics costuma não abrir lá); nos outros, o arquivo.
$('#lembrar').addEventListener('click', () => {
  const e = lerTela();
  if (ANDROID) {
    window.open(googleDas, '_blank', 'noopener');
    return;
  }
  try {
    const url = URL.createObjectURL(new Blob([gerarIcs({ hoje, atividade: e.atividade, inicioDas })], { type: 'text/calendar;charset=utf-8' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: 'lembretes-mei.ics' });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    $('#agenda-status').textContent = 'Arquivo baixado: abra para pôr o DAS e a declaração na agenda.';
  } catch {
    location.href = '/mei/lembretes-mei.ics'; // plano B: o mesmo arquivo, sem o valor do seu boleto
  }
});

ligarCompartilhar($('#compartilhar'), {
  titulo: 'Calculadora do MEI 2026: DAS e limite',
  texto: () => `MEI: boleto mensal (DAS) de ${$('#das-numero').textContent}. ${$('#limite-frase').textContent}`,
});

aplicarEstado(lerEstado(TIPOS));
calcular();
aoMudarEstado((e) => {
  aplicarEstado(e, true);
  calcular();
}, TIPOS);
