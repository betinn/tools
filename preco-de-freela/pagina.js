/**
 * pagina.js: liga a página /preco-de-freela/ às contas de conta.js.
 * Estado compartilhável no fragmento da URL (#liquido=6000&horas=40…), só com o que difere do padrão.
 */

import {
  calcularPreco,
  orcarProjeto,
  cltEquivalente,
  liquidoMesClt,
  rotuloImposto,
  converterMoeda,
  lerNumero,
  SEMANAS_NO_ANO,
  PADRAO,
} from './conta.js';
import { MEI } from '/js/fiscal-2026.js';
import { formatarReal, formatarPorcentagem, arredondar } from '/js/dinheiro.js';
import { ligarCampoDinheiro } from '/js/campo-dinheiro.js';
import { lerEstado, escreverEstado, montarFragmento, aoMudarEstado } from '/js/estado-url.js';
import { ligarCompartilhar, avisar, copiarTexto } from '/js/compartilhar.js';
import { criarResultado } from '/js/resultado.js';
import { crescer, encaixar, contar, pulsar } from '/js/animacao.js';

const $ = (s) => document.querySelector(s);

/* ---- Formatação ----------------------------------------------------------------------------- */

const SIMBOLO = { BRL: 'R$', USD: 'US$', EUR: '€' };
const NOME_MOEDA = { USD: 'dólar', EUR: 'euro' };
const formatos = {};
function formatarMoeda(valor, moeda, centavos = true) {
  if (moeda === 'BRL') return formatarReal(valor, { centavos });
  const chave = moeda + centavos;
  formatos[chave] ??= new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: moeda,
    minimumFractionDigits: centavos ? 2 : 0,
    maximumFractionDigits: centavos ? 2 : 0,
  });
  return formatos[chave].format(valor).replace(/[  ]/g, ' ');
}
const real = (v) => formatarReal(v, { centavos: false });
const realC = (v) => formatarReal(v);
const horasTxt = (h) => `${Math.round(h).toLocaleString('pt-BR')} h`;
// No passo a passo, as horas vão com as casas que tiverem (1.170,75 h), para a divisão fechar com a hora.
const horasConta = (h) => `${arredondar(h).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} h`;
const num = (v) => (Number.isInteger(v) ? String(v) : String(v).replace('.', ','));

/* ---- Estado --------------------------------------------------------------------------------- */

// chave na URL → [campo do estado, tipo]. Porcentagens vão na URL como número inteiro (30 = 30%).
const CHAVES = {
  liquido: 'liquido',
  hd: 'horasDia',
  ds: 'diasSemana',
  ferias: 'ferias',
  feriados: 'feriados',
  doente: 'doente',
  naofat: 'naoFaturavel',
  equip: 'equipamento',
  internet: 'internet',
  programas: 'programas',
  outros: 'outros',
  contador: 'contador',
  regime: 'regime',
  horas: 'horasProjeto',
  margem: 'margem',
  rodadas: 'rodadas',
  moeda: 'moeda',
  cotacao: 'cotacao',
  perda: 'perdaCambio',
};
const PORCENTO = new Set(['naoFaturavel', 'margem', 'perdaCambio']);
const TEXTO = new Set(['regime', 'moeda']);

const estado = { ...PADRAO, cotacao: null };

function cotacaoPadrao(moeda) {
  return moeda === 'EUR' ? PADRAO.cotacaoEUR : PADRAO.cotacaoUSD;
}

function lerDaUrl() {
  const bruto = lerEstado();
  for (const [chave, campo] of Object.entries(CHAVES)) {
    if (!(chave in bruto)) continue;
    const v = bruto[chave];
    if (TEXTO.has(campo)) {
      if (campo === 'regime' && ['auto', 'mei', 'simples'].includes(v)) estado.regime = v;
      if (campo === 'moeda' && ['BRL', 'USD', 'EUR'].includes(v)) estado.moeda = v;
      continue;
    }
    const n = Number(v);
    if (v.trim() === '' || !Number.isFinite(n) || n < 0) continue;
    estado[campo] = PORCENTO.has(campo) ? n / 100 : n;
  }
}

function salvarNaUrl() {
  const saida = {};
  for (const [chave, campo] of Object.entries(CHAVES)) {
    const v = estado[campo];
    if (v == null) continue;
    if (campo === 'cotacao') {
      if (estado.moeda !== 'BRL') saida[chave] = v;
      continue;
    }
    if (campo !== 'liquido' && v === PADRAO[campo]) continue;
    saida[chave] = PORCENTO.has(campo) ? arredondar(v * 100, 1) : v;
  }
  escreverEstado(saida);
}

/* ---- Campos --------------------------------------------------------------------------------- */

const resultado = criarResultado($('#resultado'), {
  formatar: (v) => formatarMoeda(v, estado.moeda, estado.moeda !== 'BRL' && v < 100),
});

const dinheiro = {};
function ligarDinheiro(id, campo, centavos = true) {
  const c = ligarCampoDinheiro($(id), {
    centavos,
    aoMudar: (v) => {
      estado[campo] = v == null ? (campo === 'liquido' || campo === 'cotacao' ? null : 0) : v;
      atualizar();
    },
  });
  dinheiro[campo] = c;
  return c;
}

/** Campos numéricos (horas, dias, %): aceitam vírgula; fora da faixa, a conta usa o limite e avisa. */
const numeros = {};
function ligarNumero(id, campo, { porcento = false } = {}) {
  const el = $(id);
  const caixa = el.closest('.campo');
  const min = Number(el.dataset.min ?? 0);
  const max = Number(el.dataset.max ?? Infinity);
  const erro = document.createElement('p');
  erro.className = 'campo-erro';
  erro.id = `${el.id}-erro`;
  erro.hidden = true;
  caixa.append(erro);
  const avisarErro = (texto) => {
    erro.textContent = texto;
    erro.hidden = !texto;
    caixa.toggleAttribute('data-erro', Boolean(texto));
    const descritos = (el.getAttribute('aria-describedby') || '').split(' ').filter((x) => x && x !== erro.id);
    if (texto) descritos.push(erro.id);
    if (descritos.length) el.setAttribute('aria-describedby', descritos.join(' '));
  };
  const ler = () => {
    const n = lerNumero(el.value);
    if (n == null) {
      if (el.value.trim() !== '') avisarErro('Use só números, com vírgula para a parte quebrada (como 7,5).');
      return false;
    }
    if (n < min || n > max) {
      // Fora da faixa não entra na conta: o preço fica com o último valor válido até a pessoa corrigir.
      const atual = porcento ? arredondar(estado[campo] * 100, 1) : estado[campo];
      avisarErro(`Use de ${num(min)} a ${num(max)}. A conta continua com ${num(atual)} até você corrigir.`);
      return false;
    }
    avisarErro('');
    estado[campo] = porcento ? n / 100 : n;
    return true;
  };
  el.addEventListener('input', () => {
    if (ler()) atualizar();
  });
  el.addEventListener('blur', () => {
    if (el.value.trim() === '') {
      avisarErro('');
      escrever();
    }
  });
  const escrever = () => {
    const v = porcento ? arredondar(estado[campo] * 100, 1) : estado[campo];
    el.value = num(v);
  };
  numeros[campo] = {
    escrever,
    // Mexeu antes do JS chegar? O valor difere do que veio no HTML.
    mexido: () => el.value !== el.defaultValue && el.value.trim() !== '',
    ler,
  };
}

function ligarFaixa(id, campo, saidaId) {
  const el = $(id);
  const saida = $(saidaId);
  el.addEventListener('input', () => {
    estado[campo] = Number(el.value) / 100;
    saida.textContent = `${el.value}%`;
    atualizar();
  });
}

/**
 * Escreve o estado nos campos. Na montagem (primeira vez), o que a pessoa já mexeu antes de o JS
 * chegar (número, opção marcada, faixa) vale mais: entra no estado em vez de ser apagado.
 */
let montado = false;
function escreverCampos() {
  dinheiro.liquido.definir(estado.liquido);
  for (const campo of ['equipamento', 'internet', 'programas', 'outros', 'contador']) dinheiro[campo].definir(estado[campo]);
  dinheiro.cotacao.definir(estado.cotacao ?? cotacaoPadrao(estado.moeda));
  for (const [campo, n] of Object.entries(numeros)) {
    if (!montado && n.mexido() && n.ler()) continue;
    n.escrever();
  }
  for (const [id, campo, saidaId] of [
    ['#nao-faturavel', 'naoFaturavel', '#nao-faturavel-valor'],
    ['#margem', 'margem', '#margem-valor'],
  ]) {
    const el = $(id);
    if (!montado && el.value !== el.defaultValue) estado[campo] = Number(el.value) / 100;
    const v = Math.round(estado[campo] * 100);
    el.value = v;
    $(saidaId).textContent = `${v}%`;
  }
  for (const nome of ['regime', 'moeda']) {
    const radios = [...document.querySelectorAll(`input[name="${nome}"]`)];
    const marcada = radios.find((r) => r.checked);
    if (!montado && marcada && !marcada.defaultChecked) {
      estado[nome] = marcada.value;
      if (nome === 'moeda' && estado.cotacao == null) {
        estado.cotacao = cotacaoPadrao(marcada.value);
        dinheiro.cotacao.definir(estado.cotacao);
      }
      continue;
    }
    for (const r of radios) r.checked = r.value === estado[nome];
  }
  montado = true;
}

/* ---- Desenho -------------------------------------------------------------------------------- */

function mostrar(el, visivel) {
  const estava = !el.hidden;
  el.hidden = !visivel;
  if (visivel && !estava) encaixar(el);
}

function camadas(barra, fracoes) {
  const els = barra.querySelectorAll('.camada');
  // A camada de baixo ocupa tudo; as de cima vão até a soma acumulada.
  fracoes.forEach((f, i) => crescer(els[i], f));
}

function textoRegime(r) {
  if (r.tipo === 'mei') return `MEI: ${realC(r.das)} por mês`;
  return `${rotuloImposto(r)}: ${real(r.imposto)} por mês`;
}

function cotacaoAtual() {
  return estado.cotacao ?? cotacaoPadrao(estado.moeda);
}

function emMoeda(valorReal) {
  if (estado.moeda === 'BRL') return valorReal;
  return converterMoeda(valorReal, { cotacao: cotacaoAtual(), perda: estado.perdaCambio });
}

let ultimo = null;

function atualizar() {
  salvarNaUrl();
  const r = calcularPreco(estado);
  ultimo = r;
  desenharResumos();
  const temValor = r && !r.erro;

  mostrar($('#cambio'), estado.moeda !== 'BRL');
  const cot = estado.cotacao;
  const cotEstranha = estado.moeda !== 'BRL' && cot != null && (cot < 1 || cot > 50);
  $('#cotacao').closest('.campo').toggleAttribute('data-erro', cotEstranha);
  $('#cotacao-erro').hidden = !cotEstranha;
  if (estado.moeda !== 'BRL') {
    $('#cotacao-rotulo').textContent = `Quanto vale 1 ${NOME_MOEDA[estado.moeda]} hoje`;
    $('#cotacao-busca').textContent = `“${NOME_MOEDA[estado.moeda]} hoje”`;
  }

  if (!r) {
    resultado.limpar('Ponha quanto quer que sobre por mês para ver o preço da sua hora.');
    for (const id of ['#resumo', '#graficos', '#clt', '#projeto-saida']) $(id).hidden = true;
    $('#barra').hidden = true;
    return;
  }
  if (r.erro) {
    resultado.limpar(
      r.erro === 'sem-horas'
        ? 'Com essas férias e folgas não sobra nenhuma hora para cobrar. Diminua os dias de folga.'
        : 'Esse valor passa do limite do Simples Nacional (R$ 4,8 milhões por ano). Aqui é caso para contador.',
    );
    for (const id of ['#resumo', '#graficos', '#clt', '#projeto-saida']) $(id).hidden = true;
    $('#barra').hidden = true;
    return;
  }

  const moeda = estado.moeda;
  const hora = emMoeda(r.horaExata);

  const horasCobradas = horasTxt(r.horas.faturaveis);
  const ingenua = `“${real(r.liquido)} ÷ ${num(r.horasMesIngenuo)} h”`;
  let frase = `Bem mais que os ${realC(r.horaIngenua)} de ${ingenua}: das ${horasTxt(r.horas.total)} do seu ano, só ${horasCobradas} viram cobrança, e o que entra ainda paga imposto e custos.`;
  if (r.horaExata <= r.horaIngenua * 1.05) {
    frase = `Com essas horas e custos, sua hora fica perto de ${ingenua}.`;
  }
  if (moeda !== 'BRL') {
    frase = `${formatarMoeda(hora, moeda)} por hora para chegarem ${realC(r.horaExata)} na sua conta, com ${NOME_MOEDA[moeda]} a ${realC(cotacaoAtual())} e ${formatarPorcentagem(estado.perdaCambio)} de perda na remessa. É o seu piso, não o teto. ${frase}`;
  }

  desenharJaConta();
  const passos = montarPassos(r);
  resultado.mostrar({ valor: hora, frase, passos });

  // Resumo
  mostrar($('#resumo'), true);
  const dia = emMoeda(r.dia);
  $('#r-dia').textContent = `${formatarMoeda(dia, moeda, false)} (${num(estado.horasDia)} h)`;
  $('#r-mes').textContent = formatarMoeda(emMoeda(r.faturamentoMes), moeda, false);
  $('#r-regime').textContent = textoRegime(r.regime);

  // Gráficos
  mostrar($('#graficos'), true);
  const fat = r.faturamentoMes;
  const gastos = r.custos + r.contador;
  camadas($('.grafico:nth-child(1) .barra'), [1, (r.liquido + gastos) / fat, r.liquido / fat]);
  $('#g-bolso').textContent = real(r.liquido);
  $('#g-custos').textContent = real(gastos);
  $('#g-custos-rotulo').textContent = r.contador > 0 ? 'Custos e contador' : 'Custos do trabalho';
  $('#g-imposto').textContent = real(r.imposto);
  const h = r.horas;
  camadas($('.grafico:nth-child(2) .barra'), [1, h.trabalhadas / h.total, h.faturaveis / h.total]);
  $('#g-fat').textContent = horasTxt(h.faturaveis);
  $('#g-naofat').textContent = horasTxt(h.naoFaturaveis);
  $('#g-folga').textContent = horasTxt(h.folga);

  // CLT equivalente
  const clt = cltEquivalente(r.liquido);
  mostrar($('#clt'), true);
  $('#clt-valor').textContent = real(clt);
  $('#clt-liquido').textContent = real(liquidoMesClt(clt));
  $('#clt-quer').textContent = real(r.liquido);
  $('#clt-ano').textContent = real(r.liquido * 12);
  // Para o /clt-x-pj chegar à mesma conta: o preço daqui já cobra os 12 meses (as férias estão na
  // hora), então lá vão 0 dias sem faturar; o mesmo regime; e os custos do trabalho e o
  // contador, cada um na sua chave.
  const regimeClt = r.regime.tipo === 'mei' ? 'mei' : r.regime.anexo.toLowerCase();
  $('#clt-link').href = `/clt-x-pj/#${montarFragmento({
    clt,
    pj: arredondar(r.faturamentoMes),
    regime: regimeClt,
    ferias: 0,
    contador: arredondar(r.contador),
    custos: arredondar(r.custos),
  })}`;

  // Barra do celular
  $('#barra').hidden = false;
  $('#barra-hora').textContent = formatarMoeda(hora, moeda, moeda !== 'BRL' && hora < 100);

  desenharProjeto(r);
  desenharNotaRegime(r);
  desenharAlertaRegime(r);
  ajustarFixo();
}

/** Aviso curto no resultado sobre a escolha do regime: a pessoa precisa saber que pode trocar. */
function desenharAlertaRegime(r) {
  const el = $('#alerta-regime');
  const partes = [];
  let forte = false;
  const limite = real(MEI.limiteAnual);
  if (r.regime.tipo === 'mei') {
    const ano = r.fatMei * 12;
    if (!r.meiCabe) {
      partes.push(`Como MEI você faturaria ${real(ano)} no ano, acima do limite de ${limite}.`);
      forte = true;
    } else if (ano > MEI.limiteAnual * 0.9) {
      partes.push(`Conta feita como MEI, mas perto do limite de ${limite} por ano: um mês bom a mais e passa.`);
      forte = true;
    } else {
      partes.push('Conta feita como MEI.');
    }
    partes.push('Se a sua profissão não pode ser MEI, troque em “Imposto”.');
  } else if (estado.moeda !== 'BRL') {
    partes.push('Imposto contado como se o cliente fosse do Brasil. Na exportação de serviço o Simples pode cobrar menos; confira com o contador.');
  }
  if (!partes.length) {
    el.hidden = true;
    return;
  }
  el.hidden = false;
  el.toggleAttribute('data-forte', forte);
  el.replaceChildren(document.createTextNode(partes.join(' ') + ' '));
  if (r.regime.tipo === 'mei') {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'link-simples';
    b.textContent = 'Ver opções de imposto';
    b.addEventListener('click', () => {
      const d = $('#ajuste-regime');
      d.open = true;
      d.scrollIntoView({ behavior: 'smooth', block: 'start' });
      d.querySelector('input:checked')?.focus({ preventScroll: true });
    });
    el.append(b);
  }
}

/* No computador, o resultado fica fixo à direita. Se ele for mais alto que a tela, o topo fixo
 * sobe (fica negativo) para o fim do cartão também aparecer ao rolar. */
const saida = $('.freela-saida');
function ajustarFixo() {
  if (!matchMedia('(min-width: 900px)').matches) {
    saida.style.top = '';
    return;
  }
  const folga = 24;
  const sobra = innerHeight - saida.offsetHeight - folga;
  saida.style.top = `${Math.min(folga, sobra)}px`;
}
addEventListener('resize', ajustarFixo);
if ('ResizeObserver' in window) new ResizeObserver(ajustarFixo).observe(saida);

/** Meia linha com o que já está na conta, para ninguém precisar abrir "Seu tempo" para conferir. */
function desenharJaConta() {
  const t = estado;
  const el = $('#ja-conta');
  el.hidden = false;
  const plural = (n, um, varios) => `${num(n)} ${n === 1 ? um : varios}`;
  el.replaceChildren(
    document.createTextNode(
      `Já conta ${plural(t.ferias, 'dia útil', 'dias úteis')} de férias, ${plural(t.feriados, 'feriado', 'feriados')}, ` +
        `${plural(t.doente, 'dia', 'dias')} de doença e ${Math.round(t.naoFaturavel * 100)}% do tempo sem cobrança. `,
    ),
  );
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'link-simples';
  b.textContent = 'Mudar';
  b.addEventListener('click', () => {
    const d = $('#ajuste-tempo');
    d.open = true;
    d.scrollIntoView({ behavior: 'smooth', block: 'start' });
    const ferias = $('#ferias');
    ferias.focus({ preventScroll: true });
    ferias.select(); // digitar troca o número inteiro, em vez de juntar com o que já estava
  });
  el.append(b);
}

function montarPassos(r) {
  const h = r.horas;
  const passos = [
    { texto: 'O que você quer que sobre por mês', valor: realC(r.liquido) },
    { texto: 'Mais os custos do trabalho', valor: `+ ${realC(r.custos)}` },
  ];
  if (r.contador > 0) passos.push({ texto: 'Mais o contador', valor: `+ ${realC(r.contador)}` });
  if (r.regime.tipo === 'mei') {
    passos.push({ texto: 'Mais o DAS do MEI (boleto fixo do mês, já com o seu INSS)', valor: `+ ${realC(r.regime.das)}` });
  } else {
    const s = r.regime;
    passos.push({
      texto: `Mais o DAS do Simples, anexo ${s.anexo} (${formatarPorcentagem(s.aliquota, { casas: 2 })} do faturamento)`,
      valor: `+ ${realC(s.das)}`,
    });
    passos.push({
      texto:
        s.anexo === 'III'
          ? `Mais INSS (11%) do pró-labore de ${real(s.proLabore)}, 28% do faturamento para ficar no anexo III`
          : `Mais INSS (11%) do pró-labore de ${real(s.proLabore)}, um salário mínimo`,
      valor: `+ ${realC(s.inss)}`,
    });
    if (s.irrf > 0) passos.push({ texto: 'Mais o imposto de renda do pró-labore', valor: `+ ${realC(s.irrf)}` });
  }
  passos.push(
    { texto: 'É o que você precisa faturar por mês', valor: `= ${realC(r.faturamentoMes)}` },
    { texto: 'No ano (× 12, porque as contas chegam até nas férias)', valor: `= ${realC(r.faturamentoAno)}` },
    {
      texto: `Horas do ano: ${SEMANAS_NO_ANO} semanas × ${num(estado.diasSemana)} dias × ${num(estado.horasDia)} h`,
      valor: horasConta(h.total),
    },
    { texto: `Menos férias, feriados e doença (${h.diasFolga} dias)`, valor: `− ${horasConta(h.folga)}` },
    {
      texto: `Menos o tempo que ninguém paga (${formatarPorcentagem(estado.naoFaturavel)} do que sobra)`,
      valor: `− ${horasConta(h.naoFaturaveis)}`,
    },
    { texto: 'São as horas que você cobra no ano', valor: `= ${horasConta(h.faturaveis)}` },
    { texto: `Valor da hora: ${realC(r.faturamentoAno)} ÷ ${horasConta(h.faturaveis)}`, valor: `= ${realC(r.horaExata)}` },
  );
  return passos;
}

function desenharNotaRegime(r) {
  const nota = $('#nota-regime');
  const limite = real(MEI.limiteAnual);
  const anoMei = real(r.fatMei * 12);
  if (estado.regime === 'mei' && !r.meiCabe) {
    nota.textContent = `Atenção: como MEI você precisaria faturar ${anoMei} no ano, acima do limite de ${limite}. Passou do limite, a empresa deixa de ser MEI.`;
    nota.dataset.alerta = '';
  } else if (r.regime.tipo === 'mei') {
    nota.textContent = `Como MEI, você faturaria ${anoMei} no ano, dentro do limite de ${limite}.`;
    delete nota.dataset.alerta;
  } else if (estado.regime === 'auto') {
    nota.textContent = `Como MEI, você precisaria faturar ${anoMei} no ano, acima do limite de ${limite}. Por isso a conta usa microempresa no Simples, com contador.`;
    delete nota.dataset.alerta;
  } else {
    nota.textContent = '';
    delete nota.dataset.alerta;
  }
}

let precoAnterior = null;
function desenharProjeto(r) {
  const p = orcarProjeto({ hora: r.horaExata, horasProjeto: estado.horasProjeto, margem: estado.margem });
  const saida = $('#projeto-saida');
  $('#projeto-vazio').hidden = Boolean(p);
  if (!p) {
    saida.hidden = true;
    return;
  }
  mostrar(saida, true);
  const moeda = estado.moeda;
  const preco = moeda === 'BRL' ? p.preco : Math.ceil(emMoeda(p.exato) / 10) * 10;
  const el = $('#projeto-preco');
  const formatar = (v) => formatarMoeda(v, moeda, false);
  if (precoAnterior && precoAnterior.moeda === moeda) {
    contar({ de: precoAnterior.valor, para: preco, aoPasso: (v) => (el.textContent = formatar(v)) });
    if (precoAnterior.valor !== preco) pulsar(el);
  } else {
    el.textContent = formatar(preco);
  }
  precoAnterior = { valor: preco, moeda };

  const horasMargem = num(arredondar(p.horasComMargem, 1));
  const margem = formatarPorcentagem(estado.margem);
  const conta =
    moeda === 'BRL'
      ? `${num(estado.horasProjeto)} h + ${margem} de margem = ${horasMargem} h × ${realC(r.horaExata)} por hora ≈ ${real(p.exato)}, arredondado para cima.`
      : `${num(estado.horasProjeto)} h + ${margem} de margem = ${horasMargem} h × ${formatarMoeda(emMoeda(r.horaExata), moeda)} por hora ≈ ${formatarMoeda(emMoeda(p.exato), moeda)}, arredondado para cima de 10 em 10. Cobrando ${formatar(preco)}, chegam cerca de ${real(preco * cotacaoAtual() * (1 - estado.perdaCambio))} na sua conta.`;
  $('#projeto-conta').textContent = conta;

  const rodadas = estado.rodadas;
  const textoRodadas =
    rodadas === 0 ? 'a entrega do que foi combinado' : rodadas === 1 ? 'até 1 rodada de ajustes' : `até ${rodadas} rodadas de ajustes`;
  const horaTxt = moeda === 'BRL' ? real(Math.ceil(r.horaExata)) : formatarMoeda(emMoeda(r.horaExata), moeda);
  $('#proposta-texto').textContent =
    `Valor do projeto: ${formatar(preco)}. ` +
    `O valor inclui todo o trabalho combinado no escopo, ${textoRodadas}, as reuniões de alinhamento e a nota fiscal. ` +
    `Pedidos fora do escopo combinado são orçados à parte, a ${horaTxt} por hora.`;
}

function desenharResumos() {
  const t = estado;
  const folga = t.ferias + t.feriados + t.doente;
  $('#resumo-tempo').textContent = `${num(t.horasDia)} h por dia, ${num(t.diasSemana)} dias por semana, ${folga} dias de folga (férias, feriados e doença), ${Math.round(t.naoFaturavel * 100)}% sem cobrança`;
  const custos = t.equipamento + t.internet + t.programas + t.outros;
  $('#resumo-custos').textContent = `${real(custos)} por mês, mais ${real(t.contador)} de contador fora do MEI`;
  const r = ultimo && !ultimo.erro ? ultimo : null;
  const nomes = { auto: 'automático', mei: 'MEI', simples: 'microempresa no Simples' };
  let atual = nomes[t.regime];
  if (r && t.regime === 'auto') atual += r.regime.tipo === 'mei' ? ': MEI' : `: Simples, anexo ${r.regime.anexo}`;
  $('#resumo-regime').textContent = atual;
}

/* ---- Início --------------------------------------------------------------------------------- */

lerDaUrl();
ligarDinheiro('#liquido', 'liquido');
for (const [id, campo] of [
  ['#equipamento', 'equipamento'],
  ['#internet', 'internet'],
  ['#programas', 'programas'],
  ['#outros', 'outros'],
  ['#contador', 'contador'],
]) {
  ligarDinheiro(id, campo);
}
ligarDinheiro('#cotacao', 'cotacao', true);
ligarNumero('#horas-dia', 'horasDia');
ligarNumero('#dias-semana', 'diasSemana');
ligarNumero('#ferias', 'ferias');
ligarNumero('#feriados', 'feriados');
ligarNumero('#doente', 'doente');
ligarNumero('#horas-projeto', 'horasProjeto');
ligarNumero('#rodadas', 'rodadas');
ligarNumero('#perda', 'perdaCambio', { porcento: true });
ligarFaixa('#nao-faturavel', 'naoFaturavel', '#nao-faturavel-valor');
ligarFaixa('#margem', 'margem', '#margem-valor');

for (const r of document.querySelectorAll('input[name="regime"]')) {
  r.addEventListener('change', () => {
    estado.regime = r.value;
    atualizar();
  });
}
for (const r of document.querySelectorAll('input[name="moeda"]')) {
  r.addEventListener('change', () => {
    const antes = estado.moeda;
    estado.moeda = r.value;
    // Trocar de moeda volta a cotação para o ponto de partida daquela moeda.
    if (antes !== r.value) {
      estado.cotacao = r.value === 'BRL' ? null : cotacaoPadrao(r.value);
      dinheiro.cotacao.definir(estado.cotacao ?? cotacaoPadrao('USD'));
    }
    atualizar();
  });
}

for (const b of document.querySelectorAll('[data-liquido]')) {
  b.addEventListener('click', () => {
    estado.liquido = Number(b.dataset.liquido);
    dinheiro.liquido.definir(estado.liquido);
    atualizar();
  });
}

const textoCompartilhar = () => {
  if (!ultimo || ultimo.erro) return 'Quanto cobrar pelo freela? Veja a conta:';
  const hora =
    estado.moeda === 'BRL'
      ? realC(ultimo.horaExata)
      : `${formatarMoeda(emMoeda(ultimo.horaExata), estado.moeda)} (${NOME_MOEDA[estado.moeda]} a ${realC(cotacaoAtual())})`;
  return `Para sobrar ${real(ultimo.liquido)} por mês como freela, a hora sai ${hora}. Veja a conta:`;
};
ligarCompartilhar($('#compartilhar'), { titulo: 'Quanto cobrar pelo meu freela?', texto: textoCompartilhar });
ligarCompartilhar($('#compartilhar-barra'), { titulo: 'Quanto cobrar pelo meu freela?', texto: textoCompartilhar });

$('#copiar-proposta').addEventListener('click', async () => {
  const ok = await copiarTexto($('#proposta-texto').textContent);
  avisar(ok ? 'Texto copiado. É só colar na proposta.' : 'Não deu para copiar: selecione o texto e copie à mão.');
});

// A barra de baixo (celular) aparece só depois que a pessoa passou do resultado e do projeto (nos
// ajustes e na FAQ), para não cobrir o campo de horas no começo nem o "Copiar texto" do projeto.
const barra = $('#barra');
let quadroBarra = 0;
function conferirBarra() {
  quadroBarra = 0;
  // Os dois blocos acabaram acima da tela: a pessoa está nos ajustes ou na FAQ.
  const passou = (el) => el.getBoundingClientRect().bottom < 0;
  barra.toggleAttribute('data-escondida', !(passou($('#resultado')) && passou($('.freela-projeto'))));
}
const pedirBarra = () => {
  quadroBarra ||= requestAnimationFrame(conferirBarra);
};
addEventListener('scroll', pedirBarra, { passive: true });
addEventListener('resize', pedirBarra);

// Link com outros números colado na mesma aba: a tela acompanha.
// Âncoras da própria página (#resultado, #liquido) também mudam o #: essas não são estado; a conta
// fica como está e o endereço volta a levar os números.
aoMudarEstado(() => {
  if (!location.hash.includes('=')) {
    salvarNaUrl();
    return;
  }
  for (const chave of Object.keys(estado)) estado[chave] = PADRAO[chave] ?? null;
  lerDaUrl();
  if (estado.cotacao == null && estado.moeda !== 'BRL') estado.cotacao = cotacaoPadrao(estado.moeda);
  escreverCampos();
  atualizar();
});

if (estado.cotacao == null && estado.moeda !== 'BRL') estado.cotacao = cotacaoPadrao(estado.moeda);
escreverCampos();
atualizar();
