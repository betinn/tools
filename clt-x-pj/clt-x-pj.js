/**
 * clt-x-pj.js: a página da calculadora CLT x PJ. A conta fica em ./conta.js (testada); aqui só a tela.
 *
 * A tela é uma sequência só: os dois valores, a resposta (número, frase, uma linha de apoio e
 * Compartilhar). O resto fica fechado em dois lugares: "Ajustar detalhes" (entradas) e "Ver a conta"
 * (a conta linha por linha dos dois lados).
 *
 * Estado no fragmento da URL (nunca na query string). Valores em reais, número simples com ponto
 * decimal, sem milhar. Chaves com o valor padrão ficam de fora do link.
 *
 *   clt=6500.50     salário CLT bruto por mês
 *   pj=9000         valor mensal da proposta PJ
 *   vr=800          VR + VA por mês                            (padrão 0)
 *   saude=600       plano de saúde por mês                     (padrão 0)
 *   plr=12000       PLR ou bônus por ano, bruto                (padrão 0)
 *   dep=1           dependentes no IR                          (padrão 0)
 *   regime=v        iii (Simples com fator R), v (anexo V) ou mei   (padrão iii)
 *   pl=3000         pró-labore por mês                         (padrão: automático)
 *   contador=250    contador por mês                           (padrão: 300 no Simples, 0 no MEI)
 *   custos=420      custos do trabalho por mês: equipamento, internet, programas (padrão 0)
 *   ferias=15       dias por ano sem faturar no PJ             (padrão 30)
 *   margem=30       aceito em links antigos e ignorado (era do "quanto pedir", que saiu da página)
 *
 * Exemplos: #pj=9000   #clt=6500.50&pj=9000   #clt=6500&pj=9000&vr=800&saude=600&regime=mei
 * Um só de clt e pj já preenche o campo dele; a resposta aparece quando os dois existem.
 */

import { ligarCampoDinheiro } from '/js/campo-dinheiro.js';
import { lerEstado, escreverEstado, aoMudarEstado } from '/js/estado-url.js';
import { ligarCompartilhar } from '/js/compartilhar.js';
import { criarResultado } from '/js/resultado.js';
import { formatarReal, formatarPorcentagem } from '/js/dinheiro.js';
import { encaixar, semMovimento, DURACAO } from '/js/animacao.js';
import { SALARIO_MINIMO, SIMPLES, MEI, FGTS, INSS_PRO_LABORE } from '/js/fiscal-2026.js';
import { compararCltPj, PADROES, CONTADOR_SIMPLES, proLaboreAutomatico } from './conta.js';

const $ = (s, raiz = document) => raiz.querySelector(s);
const $$ = (s, raiz = document) => [...raiz.querySelectorAll(s)];
const real = (v) => formatarReal(v, { centavos: false });
const pct = (v) => formatarPorcentagem(v, { casas: 1 });

const TIPOS = {
  clt: 'numero', pj: 'numero', vr: 'numero', saude: 'numero', plr: 'numero', dep: 'numero',
  regime: 'texto', pl: 'numero', contador: 'numero', custos: 'numero', ferias: 'numero', margem: 'numero',
};

// ---- Campos -----------------------------------------------------------------------------------
const dinheiro = {};
for (const id of ['clt', 'pj', 'vr', 'saude', 'plr', 'pl', 'contador', 'custos']) {
  dinheiro[id] = ligarCampoDinheiro($(`#${id}`), { aoMudar: () => atualizar() });
}
const campoDep = $('#dep');
const campoFerias = $('#ferias');

function inteiro(input, min, max, padrao) {
  const n = Math.round(Number(input.value));
  if (input.value.trim() === '' || !Number.isFinite(n)) return padrao;
  return Math.min(max, Math.max(min, n));
}
const regimeEscolhido = () => $('input[name="regime"]:checked')?.value ?? PADROES.regime;

for (const input of [campoDep, campoFerias]) {
  input.addEventListener('input', () => atualizar());
  input.addEventListener('blur', () => {
    const [min, max, padrao] = input === campoDep ? [0, 10, 0] : [0, 180, 30];
    input.value = inteiro(input, min, max, padrao);
    atualizar();
  });
}
for (const botao of $$('.passador-botao')) {
  botao.addEventListener('click', () => {
    const input = document.getElementById(botao.getAttribute('aria-controls'));
    const atual = Number(input.value) || 0;
    input.value = Math.min(Number(input.max), Math.max(0, atual + Number(botao.dataset.passo)));
    atualizar();
  });
}
for (const r of $$('input[name="regime"]')) r.addEventListener('change', () => atualizar());
$('#campos').addEventListener('submit', (e) => e.preventDefault());
// "Enter" no campo CLT vai para o PJ; no PJ, fecha o teclado.
$('#clt').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('#pj').focus(); } });
$('#pj').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('#pj').blur(); } });

// Ajudas do tipo de empresa com os números oficiais (de fiscal-2026.js, não escritos à mão no HTML).
$('[data-ajuda="iii"]').textContent = `O comum para quem presta serviço. Imposto a partir de ${pct(SIMPLES.anexos.III[0].aliquota)}. Padrão.`;
$('[data-ajuda="v"]').textContent = `Quando o contador diz "anexo V". Imposto a partir de ${pct(SIMPLES.anexos.V[0].aliquota)}.`;

// ---- Resultado ---------------------------------------------------------------------------------
const raizResultado = $('#resultado');
const resultado = criarResultado(raizResultado);
// O aviso do leitor de tela é desta página: o da peça comum anunciaria o número com a frase de antes,
// porque aqui a frase só muda quando o número para. Este anuncia uma vez, já com tudo assentado.
{
  const anuncioComum = raizResultado.querySelector('.so-leitor[aria-live]:not(#resultado-anuncio)');
  anuncioComum?.setAttribute('aria-live', 'off');
  anuncioComum?.setAttribute('aria-hidden', 'true');
}
const anuncio = $('#resultado-anuncio');
let anunciarDepois;
function anunciar(texto) {
  clearTimeout(anunciarDepois);
  anunciarDepois = setTimeout(() => (anuncio.textContent = texto), 600);
}
const rotulo = $('#resultado-rotulo');
const fraseEl = $('.resultado-frase');
const apoio = $('#apoio');
const porque = $('#porque');
const conselho = $('#conselho');
const botaoCompartilhar = $('[data-acao="compartilhar"]');
const blocoConta = $('#conta');

// O valor PJ que empata com a CLT, dito sobre a proposta.
function textoApoio(r) {
  if (r.equilibrio == null) return '';
  if (r.vencedor === 'clt') return `Para o PJ empatar, a proposta precisa ser de pelo menos ${real(r.equilibrio)} por mês.`;
  return `Se a proposta PJ for menor que ${real(r.equilibrio)} por mês, a CLT rende mais.`;
}
// Por que a diferença é menor que a diferença dos valores (quem pensa por mês desconfia).
function textoPorque(r) {
  const a = r.entradas.pj - r.entradas.clt;
  if (!(a > 0)) return '';
  return `A proposta é ${real(a)} maior por mês, mas na CLT você também recebe 13º, férias e FGTS; no PJ paga imposto e INSS por conta própria.`;
}
// O PJ ganha por pouco: o que a CLT dá e não entra na conta pode valer mais que a diferença.
function textoConselho(r) {
  if (r.vencedor !== 'pj' || !(r.porcentagem < 0.15)) return '';
  return 'Ganha por pouco: vale pedir um pouco acima, porque no PJ não há seguro-desemprego, aviso prévio nem estabilidade.';
}
const mensal = (r) => Math.abs(r.diferenca) / 12;

// ---- Ver a conta -------------------------------------------------------------------------------
function linhas(dl, lista) {
  dl.replaceChildren(
    ...lista.map(([texto, valor, total, nota]) => {
      const div = document.createElement('div');
      if (total) div.className = 'conta-total';
      const dt = document.createElement('dt');
      dt.textContent = texto;
      if (nota) {
        const small = document.createElement('small');
        small.className = 'conta-nota';
        small.textContent = nota;
        dt.append(small);
      }
      const dd = document.createElement('dd');
      dd.textContent = valor;
      div.append(dt, dd);
      return div;
    }),
  );
}

const NOTAS = {
  'mei-passou': (r) => `O faturamento passa do limite do MEI (${real(MEI.limiteAnual)} por ano): a conta usou o Simples.`,
  'caiu-no-v': (r) => `Com esse pró-labore, o fator R fica em ${pct(r.pj.fatorR)}, abaixo de ${pct(SIMPLES.fatorRMinimo)}: a empresa vai para o anexo V, mais caro.`,
  'ficou-no-iii': (r) => `Com esse pró-labore, o fator R já passa de ${pct(SIMPLES.fatorRMinimo)}: a empresa fica no anexo III, mais barato.`,
  'mei-atividade': () => 'Muitas profissões não podem ser MEI. Confira a sua antes de contar com isso.',
  'pro-labore-baixo': () => `O pró-labore não pode ser menor que um salário mínimo (${real(SALARIO_MINIMO)}).`,
};

function desenharConta(r) {
  const { clt, pj } = r;
  const c = [
    [`11 salários líquidos (${real(clt.mes.liquido)} por mês)`, real(11 * clt.mes.liquido)],
    ['Férias: salário + 1/3, líquido', real(clt.ferias.liquido)],
    ['13º, líquido', real(clt.decimo.liquido)],
  ];
  if (clt.plr.bruto > 0) c.push(['PLR, líquida', real(clt.plr.bruto - clt.plr.ir)]);
  c.push([`FGTS (${pct(FGTS)}, depositado pela empresa)`, real(clt.fgts)]);
  if (clt.beneficios > 0) c.push(['VR e VA (11 meses) e plano de saúde', real(clt.beneficios)]);
  c.push(['Total no ano', real(clt.total), true]);
  linhas($('#conta-clt'), c);

  const meses = pj.meses.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
  const parado = pj.dias === 30 ? '1 mês' : `${pj.dias} dias`;
  const p = [[
    `Faturamento: ${real(pj.valor)} × ${meses} meses`,
    real(pj.faturamento),
    false,
    pj.dias > 0 ? `${meses} meses porque o PJ fica ${parado} sem receber nas férias (muda em Ajustar detalhes).` : '',
  ]];
  if (pj.regime === 'mei') p.push(['DAS do MEI', `− ${real(pj.das)}`, false, 'O boleto fixo do mês, com o INSS e o ISS dentro, × 12.']);
  else {
    const anexo = pj.anexo === 'III'
      ? `Anexo III é a tabela mais barata do Simples para serviço. Vale porque o pró-labore é pelo menos ${pct(SIMPLES.fatorRMinimo)} do faturamento (o "fator R").`
      : `Anexo V é a tabela mais cara do Simples para serviço. Vale quando o pró-labore fica abaixo de ${pct(SIMPLES.fatorRMinimo)} do faturamento (o "fator R").`;
    p.push([`Imposto do Simples, anexo ${pj.anexo} (${pct(pj.aliquotaEfetiva)} do faturamento)`, `− ${real(pj.das)}`, false, anexo]);
    p.push([
      `INSS (${pct(INSS_PRO_LABORE)}) e IR do pró-labore de ${real(pj.proLabore)} por mês`,
      `− ${real(pj.inss + pj.irProLabore)}`,
      false,
      'Pró-labore é o salário que a sua empresa paga a você. Dele saem o INSS, que conta para a aposentadoria, e o IR. O resto da empresa sai como lucro, sem IR.',
    ]);
  }
  if (pj.contador > 0) p.push(['Contador', `− ${real(pj.contador)}`]);
  if (pj.custos > 0) p.push(['Custos do trabalho', `− ${real(pj.custos)}`]);
  p.push(['Sobra no ano', real(pj.bolso), true]);
  linhas($('#conta-pj'), p);

  const notas = r.pj.avisos.map((a) => NOTAS[a]?.(r)).filter(Boolean);
  if (r.volta) {
    const faixa = r.volta.ate == null ? `acima de ${real(r.volta.de)}` : `entre ${real(r.volta.de)} e ${real(r.volta.ate)}`;
    notas.push(`Com propostas ${faixa} por mês, a CLT volta a ganhar: passa do limite do MEI.`);
  }
  if (r.entradas.clt < SALARIO_MINIMO || r.entradas.pj < SALARIO_MINIMO) notas.push(`Um dos valores é menor que um salário mínimo (${real(SALARIO_MINIMO)}).`);
  $('#conta-notas').replaceChildren(
    ...notas.map((t) => {
      const li = document.createElement('li');
      li.textContent = t;
      return li;
    }),
  );
}

// ---- Ajustes -----------------------------------------------------------------------------------
// regime: o que a conta usou (MEI que passa do limite vira Simples), para os campos baterem com "Ver a conta".
function desenharAjudas(e, regime = e.regime) {
  $('#campo-pl').hidden = regime === 'mei';
  const fat = (e.pj || 0) * (12 - (e.ferias ?? 30) / 30);
  const auto = proLaboreAutomatico(fat, regime);
  // Os padrões entram na conta: aparecem em texto normal, com "(padrão)", não como campo vazio.
  $('#pl').placeholder = e.pj > 0 ? `${formatarReal(auto, { centavos: false, simbolo: false })} (padrão)` : 'automático';
  $('#contador').placeholder = `${regime === 'mei' ? '0' : formatarReal(CONTADOR_SIMPLES, { centavos: false, simbolo: false })} (padrão)`;
}

function resumoAjustes(e) {
  const partes = [];
  if (e.vr || e.saude) partes.push(`benefícios de ${real(e.vr + e.saude)}`);
  if (e.plr) partes.push('PLR');
  if (e.dependentes) partes.push(`${e.dependentes} dependente${e.dependentes > 1 ? 's' : ''}`);
  if (e.regime !== PADROES.regime) partes.push(e.regime === 'mei' ? 'MEI' : 'anexo V');
  if (e.ferias !== PADROES.ferias) partes.push(`${e.ferias} dias parado`);
  $('#ajustes-resumo').textContent = partes.length ? `Agora: ${partes.join(', ')}` : 'Benefícios, dependentes, tipo de empresa, férias';
}

function lerEntradas() {
  return {
    clt: dinheiro.clt.valor,
    pj: dinheiro.pj.valor,
    vr: dinheiro.vr.valor ?? 0,
    saude: dinheiro.saude.valor ?? 0,
    plr: dinheiro.plr.valor ?? 0,
    dependentes: inteiro(campoDep, 0, 10, 0),
    regime: regimeEscolhido(),
    proLabore: dinheiro.pl.valor || null,
    contador: dinheiro.contador.valor,
    custos: dinheiro.custos.valor ?? 0,
    ferias: inteiro(campoFerias, 0, 180, 30),
  };
}

function guardar(e) {
  escreverEstado({
    clt: e.clt,
    pj: e.pj,
    vr: e.vr || null,
    saude: e.saude || null,
    plr: e.plr || null,
    dep: e.dependentes || null,
    regime: e.regime !== PADROES.regime ? e.regime : null,
    pl: e.proLabore,
    contador: e.contador,
    custos: e.custos || null,
    ferias: e.ferias !== PADROES.ferias ? e.ferias : null,
  });
}

// ---- Valor baixo ---------------------------------------------------------------------------------
// Quem escreve "3" querendo dizer "3 mil": a resposta não aparece como se fosse séria; oferece o valor
// em milhares e a opção de seguir com o número digitado.
let aceitarBaixo = false;
function desenharSugestoes(e) {
  const caixa = $('#sugestoes');
  caixa.replaceChildren();
  caixa.hidden = !e;
  if (!e) return;
  for (const id of ['clt', 'pj']) {
    const v = e[id];
    if (v >= SALARIO_MINIMO || !(v > 0) || v * 1000 > 1e6) continue;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'botao botao-pequeno';
    b.textContent = `Quis dizer ${real(v * 1000)}?`;
    b.addEventListener('click', () => {
      dinheiro[id].definir(v * 1000);
      atualizar();
    });
    caixa.append(b);
  }
  const seguir = document.createElement('button');
  seguir.type = 'button';
  seguir.className = 'botao botao-secundario botao-pequeno';
  seguir.textContent = 'O valor é esse mesmo';
  seguir.addEventListener('click', () => {
    aceitarBaixo = true;
    atualizar();
  });
  caixa.append(seguir);
}
for (const id of ['clt', 'pj']) $(`#${id}`).addEventListener('input', () => { aceitarBaixo = false; }, true);

// ---- Atualizar -----------------------------------------------------------------------------------
let ultimo = null;
let assentar;

function atualizar() {
  const e = lerEntradas();
  guardar(e);
  resumoAjustes(e);
  const r = compararCltPj(e);
  desenharAjudas(e, r?.pj?.regime);

  const baixo = Boolean(r && r.pj && !aceitarBaixo && (e.clt < SALARIO_MINIMO || e.pj < SALARIO_MINIMO));
  desenharSugestoes(baixo ? e : null);
  if (!r || !r.pj || baixo) {
    ultimo = null;
    clearTimeout(assentar);
    raizResultado.classList.remove('assentando');
    raizResultado.removeAttribute('data-vencedor');
    rotulo.textContent = 'Quem rende mais';
    const falta = !e.clt && !e.pj ? 'Preencha os dois valores para ver a resposta.'
      : !e.clt ? 'Falta o salário CLT.'
      : !e.pj ? 'Falta a proposta PJ.'
      : baixo ? `Confira: ${e.clt < SALARIO_MINIMO ? `salário de ${formatarReal(e.clt)}` : `proposta de ${formatarReal(e.pj)}`} é menos que um salário mínimo.`
      : 'Esse faturamento passa do limite do Simples Nacional; a conta não cobre.';
    resultado.limpar(falta);
    anunciar(falta);
    apoio.hidden = true;
    porque.hidden = true;
    conselho.hidden = true;
    botaoCompartilhar.hidden = true;
    blocoConta.hidden = true;
    return;
  }
  const primeira = !ultimo;
  ultimo = r;

  // Número grande por mês (como a pessoa pensa); embaixo, o ano, que é a conta de verdade.
  const quantoMes = real(mensal(r));
  const quantoAno = real(Math.abs(r.diferenca));
  let frase;
  let novoRotulo;
  if (r.vencedor === 'empate') {
    novoRotulo = 'Diferença por mês';
    frase = 'Dá praticamente o mesmo nos dois.';
  } else {
    novoRotulo = r.vencedor === 'pj' ? 'A mais por mês no PJ' : 'A mais por mês na CLT';
    frase = `${quantoAno} a mais no ano, contando 13º, férias e FGTS da CLT.`;
  }
  const extras = [[porque, textoPorque(r)], [apoio, textoApoio(r)], [conselho, textoConselho(r)]];
  // O rótulo muda na hora e fica visível o tempo todo: só o número anima. As frases de baixo ficam
  // apagadas enquanto ele rola e aparecem juntas quando ele para.
  rotulo.textContent = novoRotulo;
  raizResultado.dataset.vencedor = r.vencedor;
  if (!semMovimento()) raizResultado.classList.add('assentando');
  resultado.mostrar({ valor: mensal(r), frase: primeira ? '' : fraseEl.textContent });
  clearTimeout(assentar);
  const aplicar = () => {
    raizResultado.classList.remove('assentando');
    fraseEl.textContent = frase;
    for (const [el, texto] of extras) {
      el.textContent = texto;
      el.hidden = !texto;
    }
    anunciar([`${novoRotulo}: ${quantoMes}.`, frase, ...extras.map(([, t]) => t)].filter(Boolean).join(' '));
  };
  if (semMovimento()) aplicar();
  else assentar = setTimeout(aplicar, DURACAO.lenta + 20);

  desenharConta(r);
  botaoCompartilhar.hidden = false;
  blocoConta.hidden = false;
  if (primeira && !semMovimento()) encaixar(botaoCompartilhar);
}

// ---- Compartilhar --------------------------------------------------------------------------------
ligarCompartilhar(botaoCompartilhar, {
  titulo: 'Vale mais CLT ou PJ?',
  texto: () => {
    if (!ultimo) return 'Calculadora CLT x PJ, com os impostos de 2026:';
    if (ultimo.vencedor === 'empate') return 'Nesta conta, CLT e PJ dão praticamente o mesmo no ano. Veja:';
    const lado = ultimo.vencedor === 'pj' ? 'O PJ' : 'A CLT';
    const extra = textoApoio(ultimo);
    return `${lado} rende ${real(mensal(ultimo))} a mais por mês (${real(Math.abs(ultimo.diferenca))} no ano) nesta conta.${extra ? ` ${extra}` : ''} Veja:`;
  },
});

// ---- Estado inicial pelo link ---------------------------------------------------------------------
function aplicarEstado(s) {
  for (const id of ['clt', 'pj', 'vr', 'saude', 'plr', 'pl', 'contador', 'custos']) {
    const v = s[id];
    dinheiro[id].definir(v != null && v >= 0 ? v : null);
  }
  campoDep.value = s.dep != null && s.dep >= 0 ? Math.min(10, Math.round(s.dep)) : 0;
  campoFerias.value = s.ferias != null && s.ferias >= 0 ? Math.min(180, Math.round(s.ferias)) : PADROES.ferias;
  const regime = ['iii', 'v', 'mei'].includes(s.regime) ? s.regime : PADROES.regime;
  $(`input[name="regime"][value="${regime}"]`).checked = true;
  // Detalhe vindo do link: deixa o bloco aberto, para a pessoa ver o que mudou.
  if (['vr', 'saude', 'plr', 'dep', 'regime', 'pl', 'contador', 'custos', 'ferias'].some((k) => s[k] != null)) $('#ajustes').open = true;
}

const estadoInicial = lerEstado(TIPOS);
aplicarEstado(estadoInicial);
atualizar();
// Link com a proposta e sem o salário (vem da vitrine): o campo CLT é o próximo passo. No computador ele
// recebe o foco sem rolar a página; no celular só fica destacado, para não abrir o teclado sozinho.
if (estadoInicial.pj != null && estadoInicial.clt == null) {
  const campoClt = $('#clt');
  if (matchMedia('(hover: hover) and (pointer: fine)').matches) campoClt.focus({ preventScroll: true });
  else {
    const caixa = campoClt.closest('.campo');
    caixa.classList.add('campo-chamando');
    campoClt.addEventListener('focus', () => caixa.classList.remove('campo-chamando'), { once: true });
  }
}
aoMudarEstado((s) => {
  aplicarEstado(s);
  atualizar();
}, TIPOS);
