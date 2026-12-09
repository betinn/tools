/**
 * mei.js: a página /mei. As contas ficam em mei-contas.js (sem DOM, testadas).
 * Estado no fragmento: #a=servicos&ab=3&f=52000&ate=10&x=15000&c=300 (ou ab=-1&m=3000 para quem vai abrir)
 *   a: atividade; ab: mês de abertura em 2026 (0 = antes, -1 = ainda vai abrir); f: faturado;
 *   ate: até que mês; x: o que ainda vai entrar; m: quanto espera por mês; c: contador.
 */

import { ANO, MEI_LIMITE_FUTURO } from '/js/fiscal-2026.js';
import { formatarReal, formatarPorcentagem } from '/js/dinheiro.js';
import { ligarCampoDinheiro } from '/js/campo-dinheiro.js';
import { lerEstado, escreverEstado, aoMudarEstado } from '/js/estado-url.js';
import { ligarCompartilhar } from '/js/compartilhar.js';
import { criarResultado } from '/js/resultado.js';
import { crescer, contar, encaixar } from '/js/animacao.js';
import {
  ATIVIDADES, MESES, custoMei, termometroMei, simularNovo, meiOuMe, impostoSobreExcesso, impostoRetroativo,
  gerarIcs, linkGoogleAgenda, primeiroDas, diaUtil, proximaDeclaracao,
} from './mei-contas.js';

const $ = (s) => document.querySelector(s);
const real = (v) => formatarReal(v);
const inteiro = (v) => formatarReal(v, { centavos: false });
const pct = (v, casas = 1) => formatarPorcentagem(v, { casas });
const TIPOS = { a: 'texto', ab: 'numero', f: 'numero', ate: 'numero', x: 'numero', m: 'numero', c: 'numero' };
const CONTADOR_PADRAO = 300;
const hoje = new Date();
const NO_ANO = hoje.getFullYear() === ANO;
const MES_HOJE = NO_ANO ? hoje.getMonth() + 1 : hoje.getFullYear() > ANO ? 12 : 1;
const ATE_PADRAO = MES_HOJE; // conta até hoje
const meses = (n) => `${n} ${n === 1 ? 'mês' : 'meses'}`;
const lista = (el, itens) =>
  el.replaceChildren(...itens.map((t) => Object.assign(document.createElement('li'), { textContent: t })));

// Valores em reais inteiros: assim "3.000" digitado com ponto é três mil, e não R$ 3,00.
// Se a pessoa digitar vírgula e centavos ("52.000,50"), a vírgula e o que vem depois são ignorados.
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
const campos = { faturado: ligar('#faturado'), extra: ligar('#extra'), mensal: ligar('#mensal'), contador: ligar('#contador') };
const radio = (nome) => document.querySelector(`input[name="${nome}"]:checked`);
const marcar = (nome, valor) => {
  const r = document.querySelector(`input[name="${nome}"][value="${valor}"]`);
  if (r) r.checked = true;
};

function lerTela() {
  const ab = radio('abertura') ? Number(radio('abertura').value) : null;
  return {
    escolheu: Boolean(radio('atividade')),
    abriu: ab != null, // já disse desde quando é MEI (nenhum mês vem marcado)
    atividade: radio('atividade')?.value ?? 'servicos',
    novo: ab === -1,
    mesAbertura: ab > 0 ? ab : null,
    mesAte: Number(radio('ate')?.value ?? ATE_PADRAO),
    faturado: campos.faturado.valor,
    extra: campos.extra.valor,
    mensal: campos.mensal.valor,
    contador: campos.contador.valor,
  };
}

/**
 * Põe na tela o estado do link. Na montagem (completo = false), o que não vem no link fica como
 * está: a pessoa pode ter marcado algo antes de o script carregar. Quando o link muda depois
 * (completo = true), ele manda em tudo.
 */
function aplicarEstado(e, completo = false) {
  if (ATIVIDADES[e.a]) marcar('atividade', e.a);
  else if (completo && radio('atividade')) radio('atividade').checked = false;
  if (Number.isInteger(e.ab) && e.ab >= -1 && e.ab <= 12) marcar('abertura', e.ab);
  else if (completo && radio('abertura')) radio('abertura').checked = false;
  if (Number.isInteger(e.ate) && e.ate >= 1 && e.ate <= 12) marcar('ate', e.ate);
  else if (completo || !radio('ate')) marcar('ate', ATE_PADRAO);
  campos.faturado.definir(e.f ?? null);
  campos.extra.definir(e.x ?? null);
  campos.mensal.definir(e.m ?? null);
  campos.contador.definir(e.c ?? CONTADOR_PADRAO);
}

/* ---- 1. Quanto custa ---------------------------------------------------------------------------- */
let custoAtual = null;
const EXPLICA = {
  inss: 'sua aposentadoria e auxílios (5% do salário mínimo)',
  icms: 'imposto sobre venda de mercadorias, do estado',
  iss: 'imposto sobre serviços, da prefeitura',
};

function desenharCusto(e) {
  if (!e.escolheu) return;
  const c = custoMei(e.atividade, { mesAbertura: e.mesAbertura });
  contar({ de: custoAtual ?? 0, para: c.mensal, aoPasso: (v) => ($('#custo-numero').textContent = real(v)) });
  custoAtual = c.mensal;
  $('#custo-atividade').textContent = `, ${ATIVIDADES[e.atividade].nome}`;
  const ul = $('#partes');
  const chaves = c.partes.map((p) => p.chave).join();
  if (ul.dataset.partes !== chaves) {
    ul.dataset.partes = chaves;
    ul.replaceChildren(
      ...c.partes.map((p) => {
        const li = document.createElement('li');
        li.className = 'parte';
        li.innerHTML = '<span class="parte-nome"></span><span class="parte-trilho"><span class="parte-barra"></span></span><span class="parte-valor"></span><span class="parte-explica"></span>';
        li.querySelector('.parte-nome').textContent = p.nome;
        li.querySelector('.parte-valor').textContent = real(p.valor);
        li.querySelector('.parte-explica').textContent = EXPLICA[p.chave];
        return li;
      }),
    );
  }
  ul.querySelectorAll('.parte-barra').forEach((b, i) => crescer(b, c.partes[i].valor / c.mensal));
  const forte = Object.assign(document.createElement('strong'), { textContent: real(c.ano) });
  const quando =
    e.novo ? ' em 12 boletos, num ano inteiro de MEI.'
    : c.meses === 12 ? ' (12 boletos).'
    : c.meses === 1 ? ' (1 boleto, de dezembro).'
    : ` (${c.meses} boletos, de ${MESES[12 - c.meses]} a dezembro).`;
  $('#custo-ano').replaceChildren(e.novo ? 'Por ano: ' : `No ano de ${ANO}: `, forte, quando, ' O valor é o mesmo todo mês, com ou sem faturamento.');
}

/* ---- 2. Termômetro, resultado e o que acontece ------------------------------------------------- */
const resultado = criarResultado($('#resultado'));
const ESCALA = 1.3; // o trilho vai até 130% do limite

function desenharTermometro(t) {
  $('#termo').dataset.faixa = t.faixa;
  crescer($('#termo-cheio'), Math.min(1, t.faturado / (t.limite * ESCALA)));
  crescer($('#termo-extra'), Math.min(1, t.total / (t.limite * ESCALA)));
  $('#termo-rotulo-limite').textContent = `limite ${inteiro(t.limite)}`;
  $('#termo-rotulo-20').textContent = `tolerância (+20%): ${inteiro(t.comTolerancia)}`;
  $('#legenda-faturado').textContent = `${t.novo ? 'em 12 meses' : 'faturado'} ${inteiro(t.faturado)} (${pct(t.faturado / t.limite, 0)} do limite${t.novo ? ` de ${ANO}` : ''})`;
  $('#legenda-extra').hidden = !(t.extra > 0);
  $('#legenda-extra').textContent = `em vista ${inteiro(t.extra)}`;
}

function passosJa(t, e) {
  const p = [
    e.mesAbertura
      ? { texto: `Limite de ${ANO}: R$ 6.750 por mês, de ${MESES[e.mesAbertura - 1]} a dezembro (${meses(t.meses)}, o mês da abertura conta inteiro)`, valor: real(t.limite) }
      : { texto: `Limite de ${ANO} para quem já era MEI em janeiro`, valor: real(t.limite) },
    { texto: e.mesAte === MES_HOJE && NO_ANO ? 'Menos o que entrou até hoje' : `Menos o que entrou até o fim de ${MESES[e.mesAte - 1]}`, valor: `− ${real(t.faturado)}` },
  ];
  if (t.extra > 0) p.push({ texto: 'Menos o trabalho ou venda em vista', valor: `− ${real(t.extra)}` });
  p.push({ texto: t.restante >= 0 ? 'Sobra para faturar até dezembro' : 'Passou do limite em', valor: real(Math.abs(t.restante)) });
  if (t.restante > 0 && t.mesesRestantes > 0 && !(t.extra > 0)) {
    p.push({ texto: `Dividido por ${meses(t.mesesRestantes)} (${MESES[e.mesAte]} a dezembro)`, valor: `${real(t.porMes)} por mês` });
  }
  p.push({ texto: 'Tolerância: até 20% acima do limite', valor: real(t.comTolerancia) });
  return p;
}

const LIMITE_SEGUINTE = MEI_LIMITE_FUTURO[ANO + 1];

/** Frase do modo "Ainda vou abrir": diz qual limite vale em cada ano para quem abre agora. */
function fraseNovo(t) {
  const cabe = (total, limite) =>
    total <= limite ? 'você cabe'
    : total <= limite * 1.2 ? 'você passa um pouco, mas fica dentro da tolerância de 20%'
    : 'você passa do limite, mesmo com a tolerância de 20%';
  const resto = MES_HOJE === 12 ? `só para dezembro de ${ANO}` : `de ${MESES[MES_HOJE - 1]} a dezembro de ${ANO}`;
  return (
    `Faturando ${real(t.mensal)} por mês (${inteiro(t.total)} em 12 meses): ` +
    `pelo limite de ${ANO}, de ${inteiro(6750)} por mês, ${cabe(t.total, t.limite)}. ` +
    `Abrindo agora, esse limite vale ${resto}. ` +
    `De janeiro de ${ANO + 1} em diante, vale o de ${ANO + 1}: ${inteiro(LIMITE_SEGUINTE)} por ano, e nele ${cabe(t.total, LIMITE_SEGUINTE)}.`
  );
}

function desenharResultado(t, e) {
  const rotulo = $('#resultado-rotulo');
  let frase;
  let valor;
  let passos;
  if (e.novo) {
    valor = Math.abs(t.folgaMensal);
    rotulo.textContent = t.folgaMensal >= 0 ? 'Ainda cabe por mês, de folga' : 'Passaria do limite, por mês, em';
    frase = fraseNovo(t);
    passos = [
      { texto: 'O que você espera faturar por mês', valor: real(t.mensal) },
      { texto: 'Vezes 12 meses', valor: real(t.total) },
      { texto: `Limite do MEI em ${ANO}`, valor: real(t.limite) },
      { texto: t.restante >= 0 ? 'Sobra no ano' : 'Passa no ano', valor: real(Math.abs(t.restante)) },
      { texto: `Limite de ${ANO + 1}, para quem já estiver aberto em janeiro`, valor: real(LIMITE_SEGUINTE) },
      { texto: `Abrindo em ${ANO}, o limite deste ano é R$ 6.750 por mês, do mês da abertura até dezembro`, valor: null },
    ];
  } else {
    valor = Math.abs(t.restante);
    if (t.restante >= 0) {
      rotulo.textContent = `Você ainda pode faturar em ${ANO}`;
      frase =
        t.mesesRestantes === 0 ? `É o que sobra para faturar até o fim do ano, no limite de ${inteiro(t.limite)}.`
        : t.restante === 0 ? 'Você está exatamente no limite.'
        : t.extra > 0
          ? `Depois do trabalho em vista, sobram ${inteiro(t.restante)} para faturar até o fim do ano.`
          : t.mesesRestantes === 1 ? 'É o total que sobra para faturar em dezembro.'
          : `Dá ${real(t.porMes)} por mês até dezembro (${meses(t.mesesRestantes)}).`;
    } else {
      rotulo.textContent = t.faturado > t.limite ? 'Você passou do limite em' : 'Com o trabalho, você passaria do limite em';
      frase = `${pct(t.excessoPct)} acima do limite de ${inteiro(t.limite)}${t.situacao === 'ate-20' ? ', dentro da tolerância de 20%' : ', acima da tolerância de 20%'}.`;
    }
    passos = passosJa(t, e);
  }
  resultado.mostrar({ valor, frase, passos });

  const veredito = $('#veredito');
  veredito.hidden = !(t.extra > 0);
  if (t.extra > 0) {
    const cabe = t.restante >= 0;
    veredito.dataset.cabe = cabe ? 'sim' : 'nao';
    veredito.textContent = cabe
      ? `Cabe: com o trabalho de ${inteiro(t.extra)}, você ainda fica ${inteiro(t.restante)} abaixo do limite.`
      : `Não cabe: com o trabalho de ${inteiro(t.extra)}, você passa ${inteiro(-t.restante)} do limite. Veja abaixo o que acontece.`;
  }
  $('#barra-rotulo').textContent = rotulo.textContent;
  $('.barra-mei-resumo').href = '#resultado';
  $('#barra-valor').textContent = inteiro(valor);
}

function desenharSituacao(t, e) {
  const caixa = $('#situacao');
  const antes = caixa.dataset.situacao;
  caixa.dataset.situacao = t.faixa;
  const prox = ANO + 1;
  const itens = [];
  const desde = t.meses === 12 && !e.novo ? `1º de janeiro de ${ANO}` : e.novo ? '1º de janeiro (ou a data em que abriu)' : 'a data em que você abriu';
  const acima20 = `Se passar de ${inteiro(t.comTolerancia)} (mais de 20% acima), deixa de ser MEI desde ${desde}: paga o imposto de microempresa sobre tudo o que faturou no período, com juros e multa, descontado o DAS já pago.`;
  const ate20 = `Se passar em até 20% (até ${inteiro(t.comTolerancia)}), termina o ano como MEI e vira microempresa (ME) em 1º de janeiro do ano seguinte. Paga um imposto a mais só sobre o que passou, numa guia só, sem multa.`;
  let titulo;
  let texto;
  if (t.faixa === 'folga' || t.faixa === 'perto') {
    titulo = e.novo
      ? (t.faixa === 'folga' ? `Tudo certo: cabe no limite de ${ANO}` : `Atenção: perto do limite de ${ANO}`)
      : t.faixa === 'folga' ? 'Tudo certo: você continua MEI' : 'Atenção: você está perto do limite';
    const uso = e.novo
      ? `Pelo limite de ${ANO} (${inteiro(t.limite)}), você usaria ${pct(t.fracao, 0)}.`
      : t.extra > 0
        ? `Com o trabalho em vista, você usa ${pct(t.fracao, 0)} do limite do ano (sem ele, ${pct(t.faturado / t.limite, 0)}).`
        : `Você usa ${pct(t.fracao, 0)} do limite do ano.`;
    texto = `${uso}${t.faixa === 'perto' ? ' Se passar:' : ''}`;
    itens.push(ate20, acima20);
  } else if (e.novo) {
    titulo = `Nesse ritmo, passa do limite de ${ANO}`;
    texto = `Faturando ${inteiro(t.total)} em 12 meses, você passaria ${real(t.excesso)} do limite de ${ANO} (${pct(t.excessoPct)}).`;
    itens.push(ate20, acima20, 'Talvez valha abrir já como microempresa (ME): veja a comparação abaixo e converse com um contador.');
  } else if (t.faixa === 'ate-20') {
    titulo = `Passou até 20%: vira microempresa em 1º de janeiro de ${prox}`;
    texto = `Você passa ${real(t.excesso)} do limite (${pct(t.excessoPct)}), dentro da tolerância de 20%.`;
    itens.push(
      'Até dezembro, continua MEI e paga o DAS normal.',
      `Sobre os ${real(t.excesso)} que passaram, paga cerca de ${real(impostoSobreExcesso(t.excesso, e.atividade))} de imposto, numa guia só e sem multa: faça a declaração anual (DASN-SIMEI) em janeiro de ${prox}, e o boleto sai nela.`,
      `Em 1º de janeiro de ${prox}, a empresa vira microempresa (ME) no Simples Nacional: imposto sobre o faturamento e contador. Veja quanto fica em "MEI ou ME?", abaixo.`,
      `Comunique o desenquadramento (a saída do MEI) no Portal do Simples Nacional até o último dia útil de janeiro de ${prox}. Sem isso, a multa é de R$ 50.`,
    );
  } else {
    titulo = 'Passou mais de 20%: deixa de ser MEI desde o começo';
    texto = `Você passa ${real(t.excesso)} do limite (${pct(t.excessoPct)}), acima da tolerância de 20%.`;
    itens.push(
      acima20,
      `Na conta mais otimista, só o imposto seria de uns ${real(impostoRetroativo(t.total, e.atividade, t.meses))} (${inteiro(t.total)} na primeira faixa do Simples, menos ${t.meses} DAS), fora juros e multa.`,
      'Comunique o desenquadramento (a saída do MEI) no Portal do Simples Nacional até o fim do mês seguinte ao que passou, e procure um contador.');
  }
  $('#situacao-titulo').textContent = titulo;
  $('#situacao-texto').textContent = texto;
  lista($('#situacao-lista'), itens);
  if (antes && antes !== t.faixa) encaixar(caixa);
}

/* ---- 3. MEI ou ME ------------------------------------------------------------------------------ */
const NOME_ANEXO = { I: 'a tabela do comércio (anexo I)', III: 'a tabela de serviços (anexo III)', V: 'a tabela de serviços mais cara (anexo V)' };

function desenharMe(entrada, t) {
  const r = entrada.media > 0 || entrada.mensal > 0 ? meiOuMe(entrada) : null;
  $('#me-vazio').hidden = Boolean(r);
  const conteudo = $('#me-conteudo');
  if (!r) return void (conteudo.hidden = true);
  if (conteudo.hidden) encaixar(conteudo);
  conteudo.hidden = false;
  $('#me-media').textContent = real(r.mediaMensal);
  $('#me-mei').textContent = real(r.mei);
  $('#me-me').textContent = real(r.me);
  $('#me-lado-mei').toggleAttribute('data-melhor', r.mei <= r.me);
  $('#me-lado-me').toggleAttribute('data-melhor', r.me < r.mei);
  lista($('#me-lista'), [
    `Simples Nacional, ${pct(r.aliquotaEfetiva, 2)} do faturamento: ${real(r.simples)}`,
    `INSS sobre o pró-labore (o salário que você se paga) de ${inteiro(r.proLabore)}: ${real(r.inssProLabore)}`,
    `Contador: ${real(r.contador)}`,
  ]);
  $('#me-conclusao').textContent =
    r.diferenca > 0
      ? `Como ME, você pagaria cerca de ${real(r.diferenca)} a mais por mês (${real(r.diferenca * 12)} em 12 meses). Enquanto couber no limite, o MEI sai mais barato.`
      : `Com esse faturamento, a ME sairia ${real(-r.diferenca)} mais barata por mês.`;
  const fatorR =
    r.anexo === 'III'
      ? ` Para usar a tabela de serviços mais barata, a regra do "fator R" pede pró-labore de pelo menos 28% do faturamento (${inteiro(r.mediaMensal * 0.28)})${r.mediaMensal * 0.28 < r.proLabore ? `, e o INSS não aceita pró-labore menor que um salário mínimo (${inteiro(r.proLabore)}); por isso ele é de ${inteiro(r.proLabore)}` : `; por isso ele é de ${inteiro(r.proLabore)}`}.`
      : r.anexo === 'V' ? ' Com pró-labore de um salário mínimo, o serviço cai na tabela mais cara, mas o INSS é menor.' : '';
  const base = r.mesesBase
    ? `uma média de ${real(r.mediaMensal)} por mês nos ${meses(r.mesesBase)} ${entrada.extra > 0 ? `de MEI em ${ANO} (${MESES[(entrada.mesAbertura ?? 1) - 1]} a dezembro), somando o trabalho em vista` : 'que você informou'}. ${entrada.mesAbertura ? `Para achar a porcentagem, o Simples usa essa média vezes 12 (${inteiro(r.rbt12)}), como faz com empresa nova` : `Em 12 meses, isso dá ${inteiro(r.rbt12)}, a base que o Simples usa para achar a porcentagem`}`
    : `${real(r.mediaMensal)} por mês (${inteiro(r.rbt12)} em 12 meses)`;
  const passa = r.mediaMensal * t.meses > t.limite;
  $('#me-nota').textContent = `Conta com ${NOME_ANEXO[r.anexo]}, sobre ${base}.${fatorR}${entrada.atividade === 'ambos' ? ' Contamos tudo como serviço, a conta mais cautelosa.' : ''}${passa ? ` Nesse ritmo, o ano passa de ${inteiro(t.limite)}: o MEI não comporta.` : ''}`;
}

/* ---- 4. Calendário ------------------------------------------------------------------------------ */
const dataLonga = (d) => d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' });
const diaSemana = (d) => d.toLocaleDateString('pt-BR', { weekday: 'long' });
const dataCurta = (d) => d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
let inicioDas = null;

function desenharCalendario(e) {
  inicioDas = primeiroDas({ hoje, mesAbertura: e.mesAbertura, novo: e.novo });
  const util = diaUtil(inicioDas);
  $('#das-proximo').textContent =
    `${e.novo ? 'Se abrir agora, o primeiro' : 'O próximo'}: ${dataLonga(inicioDas)}` +
    (util > inicioDas ? ` (${diaSemana(inicioDas)}: dá para pagar até ${diaSemana(util)}, ${dataCurta(util)}).` : '.');
  const dasn = proximaDeclaracao(hoje);
  $('#dasn-proximo').textContent = `A próxima: até ${dataLonga(dasn)}, sobre o faturamento de ${dasn.getFullYear() - 1}.`;
  const opcoes = { hoje, atividade: e.escolheu ? e.atividade : null, inicioDas };
  $('#google-das').href = linkGoogleAgenda('das', opcoes);
  $('#google-dasn').href = linkGoogleAgenda('dasn', opcoes);
}

// No Android, o .ics costuma não abrir no Google Agenda: lá o Google vira o botão principal.
const ANDROID = navigator.userAgentData?.platform === 'Android' || /Android/i.test(navigator.userAgent);
if (ANDROID) {
  $('#agenda').dataset.android = '';
  $('#baixar-ics').classList.add('botao-secundario');
  $('#baixar-ics').textContent = 'Baixar o arquivo de lembretes';
  document.querySelectorAll('#google-das, #google-dasn').forEach((a) => a.classList.remove('botao-secundario'));
  $('#google-texto').textContent = 'Use o Google Agenda: cada lembrete abre numa aba nova, é só salvar.';
}

$('#baixar-ics').addEventListener('click', () => {
  const e = lerTela();
  try {
    const url = URL.createObjectURL(
      new Blob([gerarIcs({ hoje, atividade: e.escolheu ? e.atividade : null, inicioDas })], { type: 'text/calendar;charset=utf-8' }),
    );
    const a = Object.assign(document.createElement('a'), { href: url, download: 'lembretes-mei.ics' });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    $('#agenda-status').textContent = 'Arquivo baixado. Abra ele para pôr os lembretes na agenda.';
  } catch {
    location.href = '/mei/lembretes-mei.ics'; // plano B: o mesmo arquivo, sem o valor do seu boleto
  }
});

/* ---- Tudo junto -------------------------------------------------------------------------------- */
function ajustarTela(e) {
  document.querySelectorAll('[data-modo]').forEach((el) => (el.hidden = el.dataset.modo !== (e.novo ? 'novo' : 'ja')));
  $('#ajuda-abertura').hidden = !(e.mesAbertura || !e.abriu); // só vale para quem abriu em 2026 (ou ainda não disse)
  const ab = e.mesAbertura ?? 0;
  document.querySelectorAll('input[name="ate"]').forEach((r) => (r.disabled = Number(r.value) < ab || Number(r.value) > MES_HOJE));
  if (radio('ate')?.disabled) marcar('ate', Math.min(Math.max(ab, Number(radio('ate').value)), MES_HOJE));
  const ate = Number(radio('ate')?.value ?? ATE_PADRAO);
  const ateQuando = NO_ANO && ate === MES_HOJE ? `até hoje (${hoje.getDate()} de ${MESES[ate - 1]})` : `até o fim de ${MESES[ate - 1]}`;
  $('#faturado-rotulo').textContent = `Quanto entrou como MEI ${!e.abriu ? 'em' : ab ? `de ${MESES[ab - 1]} de` : 'de janeiro de'} ${ANO} ${ateQuando}`;
}

function calcular() {
  let e = lerTela();
  ajustarTela(e);
  e = lerTela();
  desenharCusto(e);
  desenharCalendario(e);
  escreverEstado({
    a: e.escolheu ? e.atividade : null,
    ab: !e.abriu ? null : e.novo ? -1 : e.mesAbertura ?? 0,
    f: e.novo ? null : e.faturado,
    ate: e.novo ? null : e.mesAte,
    x: e.novo ? null : e.extra,
    m: e.novo ? e.mensal : null,
    c: e.contador === CONTADOR_PADRAO ? null : e.contador,
  });

  const valor = e.novo ? e.mensal : e.faturado;
  $('#termo').hidden = !e.abriu; // sem saber desde quando, o limite da régua pode estar errado
  const temConta = e.abriu && valor != null;
  $('#compartilhar-2').hidden = !temConta; // na barra, só quando há conta para mandar
  if (!temConta) {
    const t = termometroMei({ faturado: 0, mesAbertura: e.mesAbertura, mesAte: e.mesAte });
    resultado.limpar(
      !e.abriu ? 'Diga desde quando você é MEI: quem abriu em 2026 tem um limite menor, então a conta muda.'
      : e.novo ? 'Diga quanto espera faturar por mês para ver se cabe no MEI.'
      : 'Diga quanto já entrou para ver quanto ainda cabe no limite.',
    );
    $('#resultado-rotulo').textContent = `Quanto cabe no limite de ${ANO}`;
    desenharTermometro(t);
    $('#situacao').hidden = true;
    $('#veredito').hidden = true;
    $('#barra-rotulo').textContent = `Quanto ainda cabe em ${ANO}?`;
    $('#barra-valor').textContent = e.abriu ? 'Preencha o passo 2' : 'Diga desde quando é MEI';
    $('.barra-mei-resumo').href = '#passo-2';
    desenharMe({ atividade: e.atividade }, t);
    return;
  }
  const t = e.novo
    ? { ...simularNovo({ mensal: e.mensal }), novo: true }
    : termometroMei({ faturado: e.faturado, mesAbertura: e.mesAbertura, mesAte: e.mesAte, extra: e.extra ?? 0 });
  desenharTermometro(t);
  desenharResultado(t, e);
  $('#situacao').hidden = false;
  desenharSituacao(t, e);
  desenharMe(
    e.novo
      ? { atividade: e.atividade, mensal: e.mensal, contador: e.contador ?? 0 }
      : { atividade: e.atividade, faturado: e.faturado, mesAbertura: e.mesAbertura, mesAte: e.mesAte, extra: e.extra ?? 0, contador: e.contador ?? 0, media: e.faturado },
    t,
  );
}

document.querySelectorAll('input[type="radio"]').forEach((r) => r.addEventListener('change', calcular));
ligarCompartilhar($('#compartilhar'), {
  titulo: 'Quanto custa ser MEI?',
  texto: () =>
    resultado.valor == null
      ? `Quanto custa ser MEI e até onde dá para faturar em ${ANO}:`
      : `${$('#resultado-rotulo').textContent}: ${inteiro(resultado.valor)}. Veja a conta:`,
});
$('#compartilhar-2').addEventListener('click', () => $('#compartilhar').click());

aplicarEstado(lerEstado(TIPOS));
calcular();
aoMudarEstado((e) => {
  aplicarEstado(e, true);
  calcular();
}, TIPOS);
