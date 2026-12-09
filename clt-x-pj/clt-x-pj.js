/**
 * clt-x-pj.js: a página da calculadora CLT x PJ. A conta fica em ./conta.js (testada); aqui só a tela.
 *
 * Estado no fragmento da URL (nunca na query string). Valores em reais, número simples com ponto
 * decimal, sem milhar. Chaves com o valor padrão ficam de fora do link.
 *
 *   clt=6500.50     salário CLT bruto por mês                  (contrato com /preco-de-freela)
 *   pj=9000         valor mensal da proposta PJ                (contrato com /preco-de-freela)
 *   vr=800          VR + VA por mês                            (padrão 0)
 *   saude=600       plano de saúde por mês                     (padrão 0)
 *   plr=12000       PLR ou bônus por ano, bruto                (padrão 0)
 *   dep=1           dependentes no IR                          (padrão 0)
 *   regime=v        iii (Simples com fator R), v (anexo V) ou mei   (padrão iii)
 *   pl=3000         pró-labore por mês                         (padrão: automático)
 *   contador=250    contador por mês                           (padrão: 300 no Simples, 0 no MEI)
 *   custos=420      custos do trabalho por mês: equipamento, internet, programas (padrão 0)
 *   ferias=15       dias por ano sem faturar no PJ             (padrão 30)
 *   margem=30       margem do "quanto pedir", em %: 0, 10, 20 ou 30   (padrão 10)
 *
 * Exemplos: #pj=9000   #clt=6500.50&pj=9000   #clt=6500&pj=9000&vr=800&saude=600&regime=mei
 * Um só de clt e pj já preenche o campo dele; a resposta aparece quando os dois existem.
 */

import { ligarCampoDinheiro } from '/js/campo-dinheiro.js';
import { lerEstado, escreverEstado, aoMudarEstado } from '/js/estado-url.js';
import { ligarCompartilhar, avisar } from '/js/compartilhar.js';
import { criarResultado } from '/js/resultado.js';
import { formatarReal, formatarPorcentagem } from '/js/dinheiro.js';
import { crescer, encaixar, contar, semMovimento, DURACAO } from '/js/animacao.js';
import { SALARIO_MINIMO, SIMPLES, MEI, FGTS, INSS_PRO_LABORE } from '/js/fiscal-2026.js';
import { compararCltPj, PADROES, CONTADOR_SIMPLES, proLaboreAutomatico } from './conta.js';

const $ = (s, raiz = document) => raiz.querySelector(s);
const $$ = (s, raiz = document) => [...raiz.querySelectorAll(s)];
const real = (v) => formatarReal(v, { centavos: false });
const realC = (v) => formatarReal(v);
const pct = (v) => formatarPorcentagem(v, { casas: 1 });

const TIPOS = {
  clt: 'numero', pj: 'numero', vr: 'numero', saude: 'numero', plr: 'numero', dep: 'numero',
  regime: 'texto', pl: 'numero', contador: 'numero', custos: 'numero', ferias: 'numero', margem: 'numero',
};
const MARGENS = [0, 10, 20, 30];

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
const margemEscolhida = () => Number($('input[name="margem"]:checked')?.value ?? 10);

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
    const max = Number(input.max);
    const atual = Number(input.value) || 0;
    input.value = Math.min(max, Math.max(0, atual + Number(botao.dataset.passo)));
    atualizar();
  });
}
for (const r of $$('input[name="regime"]')) r.addEventListener('change', () => atualizar());
for (const r of $$('input[name="margem"]')) r.addEventListener('change', () => atualizar({ soNegociar: true }));
$('#campos').addEventListener('submit', (e) => e.preventDefault());
// "Enter" no campo CLT vai para o PJ; no PJ, fecha o teclado.
$('#clt').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('#pj').focus(); } });
$('#pj').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('#pj').blur(); } });

// Textos de ajuda com os números oficiais (de fiscal-2026.js, não escritos à mão no HTML).
const minimoIII = SIMPLES.anexos.III[0].aliquota;
const minimoV = SIMPLES.anexos.V[0].aliquota;
$('[data-ajuda="iii"]').textContent = `O mais comum para serviço. Pró-labore de ${pct(SIMPLES.fatorRMinimo)} do faturamento (no mínimo um salário mínimo) e imposto a partir de ${pct(minimoIII)}. É o padrão.`;
$('[data-ajuda="v"]').textContent = `Pró-labore de um salário mínimo (${real(SALARIO_MINIMO)}) e imposto a partir de ${pct(minimoV)}.`;
$('[data-ajuda="mei"]').textContent = `Boleto fixo por mês. Só se a sua profissão é permitida no MEI e o faturamento do ano cabe em ${real(MEI.limiteAnual)}.`;

// ---- Resultado ---------------------------------------------------------------------------------
const raizResultado = $('#resultado');
const resultado = criarResultado(raizResultado);
// O aviso do leitor de tela é desta página: o da peça comum anunciaria o número com a frase de antes,
// porque aqui a frase só muda quando o número para. Este anuncia uma vez, já com tudo assentado.
{
  // Desligado e escondido do leitor: no modo de leitura ele ainda seria lido, com o resultado antigo.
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
const barraAcao = $('#barra-acao');
const painelNegociar = $('#negociar');

const NOMES = {
  bolso: 'Seu bolso',
  ir: 'Impostos',
  inss: 'INSS',
  fgts: 'FGTS',
  beneficios: 'Benefícios',
  custos: 'Contador',
};
const ORDEM = ['bolso', 'beneficios', 'fgts', 'inss', 'ir', 'custos'];

function prepararBarras() {
  for (const trilho of $$('.barra-trilho')) {
    trilho.replaceChildren(
      ...ORDEM.map((parte, i) => {
        const el = document.createElement('div');
        el.className = 'barra-parte';
        el.dataset.parte = parte;
        el.style.zIndex = String(ORDEM.length - i);
        return el;
      }),
    );
  }
}
prepararBarras();

function desenharBarras(r) {
  const lados = { clt: r.clt.partes, pj: r.pj.partes };
  const totais = Object.fromEntries(Object.entries(lados).map(([k, p]) => [k, ORDEM.reduce((s, x) => s + p[x], 0)]));
  const maior = Math.max(totais.clt, totais.pj, 1);
  for (const [lado, partes] of Object.entries(lados)) {
    const linha = $(`.barra-linha[data-lado="${lado}"]`);
    let acumulado = 0;
    // A última camada com valor não leva o fio de separação: sem isso, o fim da barra parecia uma fatia vazia.
    const ultima = ORDEM.filter((p) => partes[p] > 0.5).at(-1);
    for (const parte of ORDEM) {
      acumulado += partes[parte];
      const el = $(`.barra-parte[data-parte="${parte}"]`, linha);
      el.classList.toggle('barra-fim', parte === ultima);
      crescer(el, acumulado / maior);
    }
    const legenda = $('.barra-legenda', linha);
    legenda.replaceChildren(
      ...ORDEM.filter((p) => partes[p] > 0.5).map((p) => {
        const li = document.createElement('li');
        li.dataset.parte = p;
        let nome = p === 'ir' && lado === 'pj' && r.pj.regime === 'mei' ? 'DAS do MEI (INSS + ISS)' : p === 'ir' && lado === 'clt' ? 'IR' : NOMES[p];
        if (p === 'custos' && r.pj.custos > 0) nome = r.pj.contador > 0 ? 'Contador e custos' : 'Custos do trabalho';
        li.append(`${nome} `);
        const b = document.createElement('b');
        b.textContent = real(partes[p]);
        li.append(b);
        return li;
      }),
    );
  }
  $('#total-clt').textContent = `${real(totais.clt)} pagos pela empresa no ano`;
  const meses = r.pj.meses.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
  $('#total-pj').textContent = r.pj.dias > 0 ? `${real(totais.pj)} faturados no ano (${meses} meses: ${r.pj.dias} dias parado)` : `${real(totais.pj)} faturados no ano`;
}

const TEXTO_AVISO = {
  'mei-passou': (r) => `Com ${real(r.pj.faturamento)} no ano, o faturamento passa do limite do MEI (${real(MEI.limiteAnual)}), então a conta usou o Simples, com contador. Acima de ${real(r.tetoMei)} por mês, uma proposta um pouco maior pode render menos que uma dentro do MEI.`,
  'caiu-no-v': (r) => `Com esse pró-labore, o fator R fica em ${pct(r.pj.fatorR)}, abaixo de ${pct(SIMPLES.fatorRMinimo)}: a empresa cai no anexo V, que cobra mais imposto. Deixe o pró-labore vazio para o automático.`,
  'ficou-no-iii': (r) => `Com pró-labore de ${real(r.pj.proLabore)}, o fator R já fica em ${pct(r.pj.fatorR)} (${pct(SIMPLES.fatorRMinimo)} ou mais): a empresa fica no anexo III mesmo, que cobra menos.`,
  'mei-atividade': () => 'Confira na lista oficial se a sua atividade pode ser MEI: muitas profissões intelectuais e regulamentadas não podem. Se não puder, use o Simples.',
  'valor-baixo': () => `Algum valor ficou abaixo de um salário mínimo (${real(SALARIO_MINIMO)}). Confira se digitou o número inteiro, como 3.200 ou 3200.`,
  'pro-labore-baixo': () => `O pró-labore não pode ser menor que um salário mínimo (${real(SALARIO_MINIMO)}).`,
};

function nomeRegime(pj) {
  if (pj.regime === 'mei') return 'MEI';
  return `Simples Nacional, anexo ${pj.anexo}`;
}

function passos(r) {
  const { clt, pj, entradas: e } = r;
  const lista = [
    { texto: `CLT: 11 meses de salário. ${realC(clt.mes.bruto)} menos INSS (${realC(clt.mes.inss)}) e IR (${realC(clt.mes.ir)}) dá ${realC(clt.mes.liquido)} por mês`, valor: real(11 * clt.mes.liquido) },
    { texto: `Mês de férias: salário + 1/3 = ${realC(clt.ferias.bruto)}, menos INSS e IR`, valor: real(clt.ferias.liquido) },
    { texto: `13º salário, menos INSS e IR (o IR do 13º é calculado à parte)`, valor: real(clt.decimo.liquido) },
  ];
  if (clt.plr.bruto > 0) lista.push({ texto: `PLR de ${real(clt.plr.bruto)}, menos o IR da tabela da PLR (${realC(clt.plr.ir)})`, valor: real(clt.plr.bruto - clt.plr.ir) });
  lista.push({ texto: `FGTS: ${pct(FGTS)} de tudo o que é salário (${real(clt.brutoSalarios)}), depositado pela empresa`, valor: real(clt.fgts) });
  if (clt.beneficios > 0) lista.push({ texto: `VR e VA × 11 meses (no mês de férias não vem) e plano de saúde × 12`, valor: real(clt.beneficios) });
  lista.push({ texto: 'Total da CLT no ano', valor: real(clt.total) });

  const meses = pj.meses.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
  lista.push({ texto: `PJ: ${real(pj.valor)} × ${meses} meses (${pj.dias} dias parado sem nota)`, valor: real(pj.faturamento) });
  if (pj.regime === 'mei') {
    lista.push({ texto: 'MEI: boleto mensal (DAS) × 12, com o INSS dentro', valor: `− ${real(pj.das)}` });
  } else {
    lista.push({ texto: `${nomeRegime(pj)}: ${pct(pj.aliquotaEfetiva)} do faturamento (fator R de ${pct(pj.fatorR)})`, valor: `− ${real(pj.das)}` });
    lista.push({ texto: `Pró-labore de ${realC(pj.proLabore)} por mês: INSS de ${pct(INSS_PRO_LABORE)} (${realC(pj.proLaboreInss)}) e IR (${realC(pj.proLaboreIr)}), × 12`, valor: `− ${real(pj.inss + pj.irProLabore)}` });
  }
  if (pj.contador > 0) lista.push({ texto: `Contador: ${real(pj.contador / 12)} por mês × 12`, valor: `− ${real(pj.contador)}` });
  if (pj.custos > 0) lista.push({ texto: `Custos do trabalho: ${real(pj.custos / 12)} por mês × 12`, valor: `− ${real(pj.custos)}` });
  lista.push({ texto: 'O que sobra no PJ no ano (o resto sai como lucro, sem IR)', valor: real(pj.bolso) });
  lista.push({
    texto: r.diferenca >= 0 ? 'Diferença a favor do PJ' : 'Diferença a favor da CLT',
    valor: real(Math.abs(r.diferenca)),
  });
  return lista;
}

let contagemPedido = null;
let pedidoAnterior = null;

function textoPronto(r, cobre) {
  const perdas = `(13º, férias pagas, FGTS${r.clt.beneficios > 0 ? ', benefícios' : ''}) e os impostos e custos de manter uma empresa`;
  if (cobre) {
    return (
      `Olá! Agradeço a proposta. Fiz as contas de trocar a CLT pelo PJ, considerando o que deixo de ter ${perdas}, ` +
      `e o valor de ${real(r.entradas.pj)} por mês faz sentido para mim. Podemos seguir com ele?`
    );
  }
  return (
    `Olá! Agradeço a proposta. Fiz as contas de trocar a CLT pelo PJ, considerando o que deixo de ter ${perdas}. ` +
    `Para a mudança fazer sentido para mim, eu precisaria de ${real(r.pedido)} por mês. ` +
    `Podemos conversar sobre esse valor?`
  );
}

function desenharNegociar(r) {
  const valor = $('#pedido-valor');
  if (r.pedido == null) {
    valor.textContent = '–';
    return;
  }
  // Se a proposta já passa da meta, o certo é aceitar a proposta, nunca pedir menos que ela.
  const cobre = r.pedido <= r.entradas.pj;
  const mostrar = cobre ? r.entradas.pj : r.pedido;
  contagemPedido?.parar();
  contagemPedido = contar({ de: pedidoAnterior ?? mostrar, para: mostrar, aoPasso: (v) => (valor.textContent = real(v)) });
  pedidoAnterior = mostrar;
  $('.pedido-rotulo').textContent = cobre ? 'Pode aceitar' : 'Peça';
  const meta = r.margem > 0 ? `o total da CLT mais ${pct(r.margem)} (${real(r.clt.total * (1 + r.margem))})` : `o total da CLT (${real(r.clt.total)})`;
  $('#pedido-explica').textContent = cobre
    ? `A proposta de ${real(r.entradas.pj)} por mês já passa d${meta}: sobram ${real(r.pj.bolso)} por ano no PJ. Não precisa pedir mais.` +
      (r.equilibrio != null ? ` O piso: abaixo de ${real(r.equilibrio)} por mês, o PJ não compensa.` : '')
    : `Com ${real(r.pedido)} por mês, sobram ${real(r.pedidoBolso)} por ano no PJ, pelo menos ${meta}. São ${real(r.pedido - r.entradas.pj)} a mais por mês que a proposta.`;
  $('#texto-pronto').value = textoPronto(r, cobre);
}

function desenharAvisos(r) {
  const ul = $('#avisos');
  const avisos = [...r.pj.avisos];
  if (r.entradas.clt < SALARIO_MINIMO || r.entradas.pj < SALARIO_MINIMO) avisos.unshift('valor-baixo');
  ul.replaceChildren(
    ...avisos.map((a) => {
      const li = document.createElement('li');
      li.textContent = TEXTO_AVISO[a]?.(r) ?? '';
      return li;
    }),
  );
}

// Texto de ajuda do pró-labore e do contador: mostra o automático com os números de agora.
function desenharAjudas(e) {
  const regime = e.regime;
  const campoPl = $('#campo-pl');
  campoPl.hidden = regime === 'mei';
  const fat = (e.pj || 0) * (12 - (e.ferias ?? 30) / 30);
  const auto = proLaboreAutomatico(fat, regime);
  $('#pl').placeholder = e.pj > 0 ? `automático: ${formatarReal(auto, { centavos: false, simbolo: false })}` : 'automático';
  $('#pl-ajuda').textContent =
    regime === 'iii'
      ? `O "salário" que a empresa paga a você, com INSS. Vazio: ${pct(SIMPLES.fatorRMinimo)} do faturamento do ano dividido por 12${e.pj > 0 ? ` (agora, ${real(auto)})` : ''}, o mínimo para ficar no anexo III, e nunca menos que um salário mínimo (${real(SALARIO_MINIMO)}).`
      : `O "salário" que a empresa paga a você, com INSS. Vazio: um salário mínimo (${real(SALARIO_MINIMO)}).`;
  $('#contador').placeholder = regime === 'mei' ? '0' : String(CONTADOR_SIMPLES);
}

let ultimo = null;
let aceitarBaixo = false;
let assentar;

// Valor abaixo de um salário mínimo (quem escreve "3" querendo dizer "3 mil"): não mostra a resposta
// como se fosse séria; oferece o valor em milhares e a opção de seguir com o número digitado.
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

// A proposta cabe no MEI e a pessoa não escolheu MEI: a conta como MEI aparece ao lado, com um botão.
function desenharAlternativa(r) {
  const caixa = $('#alternativa');
  const m = r.comoMei;
  caixa.hidden = !m;
  if (!m) return;
  const lado = m.vencedor === 'pj' ? `o PJ renderia ${real(m.diferenca)} a mais por ano` : m.vencedor === 'clt' ? `a CLT ainda renderia ${real(-m.diferenca)} a mais por ano` : 'daria praticamente o mesmo';
  // A resposta de cima continua a do Simples, que vale para qualquer profissão; o MEI é um "e se", com a regra de quem pode.
  $('#alternativa-texto').textContent =
    `A resposta acima é no Simples, com contador, que vale para qualquer profissão. Como MEI, ${lado}. ` +
    `Mas só pode ser MEI quem fatura até ${real(MEI.limiteAnual)} por ano, não tem sócio e tem uma atividade da lista permitida: ` +
    `a maioria das profissões regulamentadas (médico, advogado, engenheiro…) não pode. Confira antes de contar com isso.`;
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
    margem: margemEscolhida() / 100,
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
    margem: e.margem !== PADROES.margem ? Math.round(e.margem * 100) : null,
  });
}

function resumoAjustes(e) {
  const partes = [];
  partes.push(e.vr || e.saude ? `benefícios de ${real(e.vr + e.saude)} por mês` : 'sem benefícios');
  if (e.plr) partes.push('com PLR');
  if (e.dependentes) partes.push(`${e.dependentes} dependente${e.dependentes > 1 ? 's' : ''}`);
  partes.push(e.regime === 'mei' ? (ultimo?.pj?.regime && ultimo.pj.regime !== 'mei' ? 'MEI pedido, mas a conta usou o Simples (passou do limite)' : 'empresa MEI') : 'empresa no Simples');
  partes.push(`${e.ferias} dias por ano sem receber no PJ`);
  const resumo = $('#ajustes-resumo');
  resumo.textContent = `Agora: ${partes.join(', ')}.`;
  const dica = document.createElement('span');
  dica.className = 'so-toque';
  dica.textContent = ' Toque para mudar.';
  resumo.append(dica);
}

function atualizar({ soNegociar = false } = {}) {
  const e = lerEntradas();
  guardar(e);
  desenharAjudas(e);
  resumoAjustes(e);
  const r = compararCltPj(e);

  const baixo = Boolean(r && r.pj && !aceitarBaixo && (e.clt < SALARIO_MINIMO || e.pj < SALARIO_MINIMO));
  desenharSugestoes(baixo ? e : null);
  if (!r || !r.pj || baixo) {
    ultimo = null;
    clearTimeout(assentar);
    raizResultado.classList.remove('assentando');
    raizResultado.removeAttribute('data-vencedor');
    rotulo.textContent = 'Quem rende mais no ano';
    const falta = !e.clt && !e.pj ? 'Preencha os dois valores para ver a resposta.' : !e.clt ? 'Falta o salário CLT.' : !e.pj ? 'Falta a proposta PJ.' : baixo ? `Confira os valores: ${e.clt < SALARIO_MINIMO ? `salário de ${realC(e.clt)}` : `proposta de ${realC(e.pj)}`} é menos que um salário mínimo (${real(SALARIO_MINIMO)}).` : 'Esse faturamento passa do limite do Simples Nacional; a conta não cobre.';
    $('#dica-beneficios').hidden = true;
    $('#alternativa').hidden = true;
    resultado.limpar(falta);
    anunciar(falta);
    barraAcao.hidden = true;
    return;
  }
  const primeira = !ultimo;
  ultimo = r;

  if (!soNegociar) {
    const quanto = real(Math.abs(r.diferenca));
    let frase;
    let novoRotulo;
    if (r.vencedor === 'empate') {
      novoRotulo = 'Diferença por ano';
      frase = 'Dá praticamente o mesmo nos dois.';
    } else {
      const lado = r.vencedor === 'pj' ? 'PJ' : 'CLT';
      novoRotulo = `A mais por ano na ${lado === 'PJ' ? 'proposta PJ' : 'CLT'}`;
      // Com um valor abaixo do mínimo aceito de propósito, a porcentagem vira absurdo (ex.: 128.985%): fica só o valor.
      const comPct = e.clt >= SALARIO_MINIMO && e.pj >= SALARIO_MINIMO;
      frase = comPct
        ? `${lado} rende ${quanto} a mais por ano (${pct(r.porcentagem)} a mais que ${lado === 'PJ' ? 'a CLT' : 'o PJ'}).`
        : `${lado} rende ${quanto} a mais por ano.`;
    }
    // O número rola por DURACAO.lenta; rótulo, cor e frase só mudam quando ele para, para os dois
    // nunca dizerem coisas diferentes na tela.
    const fraseEl = $('.resultado-frase');
    // Enquanto o número rola, rótulo e frase ficam apagados: nada na tela pode ser lido pela metade.
    if (!semMovimento()) raizResultado.classList.add('assentando');
    resultado.mostrar({ valor: Math.abs(r.diferenca), frase: primeira ? '' : fraseEl.textContent, passos: passos(r) });
    clearTimeout(assentar);
    const aplicarFrase = () => {
      raizResultado.classList.remove('assentando');
      raizResultado.dataset.vencedor = r.vencedor;
      rotulo.textContent = novoRotulo;
      fraseEl.textContent = frase;
      anunciar(`${novoRotulo}: ${quanto}. ${frase}`);
    };
    if (semMovimento()) aplicarFrase();
    else assentar = setTimeout(aplicarFrase, DURACAO.lenta + 20);

    $('#equilibrio').replaceChildren();
    if (r.equilibrio != null) {
      const forte = document.createElement('strong');
      forte.textContent = `${real(r.equilibrio)} por mês`;
      $('#equilibrio').append('Ponto de equilíbrio: abaixo de ', forte, ', a CLT ganha.');
      // Uma frase só: se o equilíbrio já é no Simples, a CLT ganha em toda a faixa do MEI e a "volta" logo
      // acima do limite fica dentro do "abaixo de", então não se repete.
      if (r.tetoMei != null && r.equilibrio > r.tetoMei) {
        $('#equilibrio').append(' No MEI o PJ não chega à CLT: o equilíbrio já é no Simples, com contador.');
      } else if (r.volta) {
        const faixa = r.volta.ate == null ? `acima de ${real(r.volta.de)}` : `entre ${real(r.volta.de)} e ${real(r.volta.ate)}`;
        $('#equilibrio').append(` Mas ${faixa} por mês a CLT volta a ganhar: o faturamento passa do limite do MEI e a conta vai para o Simples, com mais imposto e contador.`);
      }
    }
    $('#mes-clt').textContent = real(r.clt.total / 12);
    $('#mes-pj').textContent = real(r.pj.bolso / 12);
    desenharAvisos(r);
    $('#dica-beneficios').hidden = r.clt.beneficios > 0;
    desenharAlternativa(r);
    $('#barra-resumo').textContent = r.vencedor === 'empate' ? 'Empate no ano' : `${r.vencedor === 'pj' ? 'PJ' : 'CLT'} rende ${quanto} a mais por ano`;
    desenharBarras(r);
    barraAcao.hidden = false;
    if (primeira) {
      encaixar($('.so-com-resultado'));
      if (!semMovimento()) encaixar(barraAcao);
    }
  }
  resumoAjustes(e);
  desenharNegociar(r);
}

// ---- Ações ---------------------------------------------------------------------------------------
function abrirNegociar() {
  const abrir = painelNegociar.hidden;
  painelNegociar.hidden = false;
  for (const b of $$('[data-acao="negociar"]')) b.setAttribute('aria-expanded', 'true');
  if (abrir) encaixar(painelNegociar);
  const y = painelNegociar.getBoundingClientRect().top + scrollY - 16;
  scrollTo({ top: y, behavior: semMovimento() ? 'auto' : 'smooth' });
  $('#negociar-titulo').focus({ preventScroll: true });
}
for (const b of $$('[data-acao="negociar"]')) b.addEventListener('click', abrirNegociar);

for (const b of $$('[data-acao="compartilhar"]')) {
  ligarCompartilhar(b, {
    titulo: 'Vale mais CLT ou PJ?',
    texto: () => {
      if (!ultimo) return 'Calculadora CLT x PJ, com os impostos de 2026:';
      if (ultimo.vencedor === 'empate') return 'Nesta conta, CLT e PJ dão praticamente o mesmo no ano. Veja:';
      const lado = ultimo.vencedor === 'pj' ? 'O PJ' : 'A CLT';
      // Com "Quanto pedir" aberto, a frase leva a sugestão que está na tela.
      let pedido = '';
      if (!painelNegociar.hidden && ultimo.pedido != null) {
        pedido = ultimo.pedido <= ultimo.entradas.pj
          ? ` A proposta de ${real(ultimo.entradas.pj)} por mês já cobre a troca.`
          : ` Para valer a troca, peça ${real(ultimo.pedido)} por mês.`;
      }
      return `${lado} rende ${real(Math.abs(ultimo.diferenca))} a mais por ano nesta conta.${pedido} Veja:`;
    },
  });
}

$('#copiar-texto').addEventListener('click', async () => {
  const area = $('#texto-pronto');
  try {
    await navigator.clipboard.writeText(area.value);
    avisar('Texto copiado. É só colar na conversa.');
  } catch {
    area.focus();
    area.select();
    const ok = document.execCommand?.('copy');
    avisar(ok ? 'Texto copiado. É só colar na conversa.' : 'Selecionei o texto: copie e cole na conversa.');
  }
});

$('#usar-mei').addEventListener('click', () => {
  $('input[name="regime"][value="mei"]').checked = true;
  atualizar();
  raizResultado.scrollIntoView({ behavior: semMovimento() ? 'auto' : 'smooth', block: 'start' });
});
for (const id of ['clt', 'pj']) $(`#${id}`).addEventListener('input', () => { aceitarBaixo = false; }, true);

$('#abrir-beneficios').addEventListener('click', (ev) => {
  ev.preventDefault();
  $('#ajustes').open = true;
  $('#vr').scrollIntoView({ behavior: semMovimento() ? 'auto' : 'smooth', block: 'center' });
  $('#vr').focus({ preventScroll: true });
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
  const margem = MARGENS.includes(s.margem) ? s.margem : 10;
  $(`input[name="margem"][value="${margem}"]`).checked = true;
  // Detalhe vindo do link: deixa o painel aberto, para a pessoa ver o que mudou.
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

// O resumo da barra presa só aparece quando o número grande saiu da tela (no celular).
if ('IntersectionObserver' in window) {
  new IntersectionObserver(([entrada]) => {
    $('#barra-resumo').hidden = entrada.isIntersecting;
  }).observe($('.resultado-numero'));
}
