/**
 * mei-contas.js: as contas da página /mei, sem DOM (testadas em tests/mei.test.mjs).
 *
 *   custoMei('servicos', { mesAbertura: 3 })
 *     // { mensal: 86.05, partes: [{nome:'INSS',valor:81.05}, {nome:'ISS',valor:5}], meses: 10, ano: 860.5 }
 *   termometroMei({ faturado: 52000, mesAbertura: 3, mesAte: 10, extra: 15000 })
 *     // limite 67.500, ainda pode 500, R$ 250 por mês em novembro e dezembro…
 *   meiOuMe({ atividade: 'servicos', faturado: 52000, mesAbertura: 3, mesAte: 10, contador: 300 })
 *   gerarIcs({ hoje: new Date(2026, 11, 8), atividade: 'servicos' })  // texto do .ics
 *
 * Números fiscais: só de ../js/fiscal-2026.js. Contas comuns: ../js/impostos.js.
 * Mês: 1 = janeiro … 12 = dezembro. mesAbertura null ou 0 = abriu antes do ano.
 */

import { ANO, MEI, MEI_PRAZOS, SALARIO_MINIMO, SIMPLES, SIMPLES_COMERCIO_INDUSTRIA } from '../js/fiscal-2026.js';
import { dasMei, limiteMei, situacaoMei, aliquotaEfetivaSimples, inssProLabore } from '../js/impostos.js';
import { arredondar } from '../js/dinheiro.js';

export const ATIVIDADES = Object.freeze({
  comercio: { nome: 'comércio ou indústria', partes: ['inss', 'icms'] },
  servicos: { nome: 'serviços', partes: ['inss', 'iss'] },
  ambos: { nome: 'comércio e serviços', partes: ['inss', 'icms', 'iss'] },
});

const NOME_PARTE = { inss: 'INSS', icms: 'ICMS', iss: 'ISS' };
export const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

const mesValido = (m) => Number.isInteger(m) && m >= 1 && m <= 12;

/** Meses de MEI no ano: do mês da abertura (inteiro) a dezembro, ou 12. */
export function mesesNoAno(mesAbertura) {
  return mesValido(mesAbertura) ? 12 - mesAbertura + 1 : 12;
}

/** O DAS da atividade, o que compõe o valor e quanto dá no ano (desde a abertura, se abriu no ano). */
export function custoMei(atividade, { mesAbertura } = {}) {
  const mensal = dasMei(atividade);
  const partes = ATIVIDADES[atividade].partes.map((p) => ({ chave: p, nome: NOME_PARTE[p], valor: MEI.das[p] }));
  const meses = mesesNoAno(mesAbertura);
  return { mensal, partes, meses, ano: arredondar(mensal * meses) };
}

/**
 * O termômetro do limite.
 * @param {object} p
 * @param {number} p.faturado quanto faturou no ano até o fim de mesAte
 * @param {number} [p.mesAbertura] mês em que abriu no ano (null: antes do ano)
 * @param {number} p.mesAte até que mês vai o faturamento informado
 * @param {number} [p.extra] o que ainda vai entrar até dezembro (um trabalho em vista)
 */
export function termometroMei({ faturado = 0, mesAbertura = null, mesAte = 12, extra = 0 }) {
  const abertura = mesValido(mesAbertura) ? mesAbertura : null;
  const total = arredondar((faturado || 0) + (extra || 0));
  const s = situacaoMei({ faturamento: total, mesAbertura: abertura ?? undefined });
  const restante = arredondar(s.limite - total);
  const mesesRestantes = Math.max(0, 12 - mesAte);
  const porMes = mesesRestantes > 0 && restante > 0 ? arredondar(restante / mesesRestantes) : 0;
  const fracao = s.limite > 0 ? total / s.limite : 0;
  // Faixa de cor: folga (até 80%), perto (80% a 100%), ate-20 e acima-20.
  let faixa = s.situacao;
  if (faixa === 'dentro') faixa = fracao > 0.8 ? 'perto' : 'folga';
  return {
    ...s,
    meses: mesesNoAno(abertura),
    faturado: faturado || 0,
    extra: extra || 0,
    total,
    restante,
    mesesRestantes,
    porMes,
    fracao,
    faixa,
    excessoPct: s.limite > 0 ? Math.max(0, total / s.limite - 1) : 0,
    mesesFaturando: mesesFaturando(abertura, mesAte),
  };
}

/**
 * A conta da página: com o faturamento de um mês comum, até onde vai o ano e em que mês passa do limite.
 * @param {object} p
 * @param {number} [p.mensal] quanto fatura num mês comum (sem ele, usa a média do que já entrou)
 * @param {number} [p.mesAbertura] mês da abertura no ano (null: antes do ano)
 * @param {boolean} [p.novo] ainda vai abrir: compara 12 meses com o limite do ano inteiro
 * @param {number} [p.faturado] o que já entrou no ano até o fim de mesHoje (opcional)
 * @param {number} p.mesHoje mês de hoje (1 a 12)
 * @returns {null | {mensal, limite, comTolerancia, projetado, falta, fracao, faixa, mesPassa, jaPassou, mesesAte}}
 *   mesPassa: mês do ano em que o total passa do limite (null: não passa); no modo novo, o
 *   número do mês de MEI (1º, 2º…). falta: quanto ainda cabe no ano (negativo: quanto passa).
 *   faixa: folga (até 70%), perto (70% a 100%), ate-20, acima-20.
 */
export function projecaoMei({ mensal = null, mesAbertura = null, novo = false, faturado = null, mesHoje }) {
  const abertura = !novo && mesValido(mesAbertura) ? mesAbertura : null;
  const inicio = abertura ?? 1;
  const temFaturado = !novo && faturado != null && faturado >= 0;
  let porMes = mensal;
  if (!(porMes > 0) && temFaturado) {
    const mesesAteHoje = Math.max(1, mesHoje - inicio + 1);
    porMes = faturado / mesesAteHoje;
  }
  if (!(porMes > 0)) return null;
  const limite = novo ? MEI.limiteAnual : limiteMei({ mesAbertura: abertura ?? undefined });
  let projetado;
  let mesPassa = null;
  let jaPassou = false;
  if (temFaturado) {
    projetado = faturado + porMes * (12 - mesHoje);
    if (faturado > limite) jaPassou = true;
    else {
      const k = Math.floor((limite - faturado) / porMes) + 1;
      if (mesHoje + k <= 12) mesPassa = mesHoje + k;
    }
  } else {
    const meses = novo ? 12 : 12 - inicio + 1;
    projetado = porMes * meses;
    const k = Math.floor(limite / porMes) + 1;
    if (k <= meses) mesPassa = novo ? k : inicio + k - 1;
  }
  projetado = arredondar(projetado);
  const fracao = projetado / limite;
  const faixa = fracao <= 0.7 ? 'folga' : fracao <= 1 ? 'perto' : fracao <= 1 + MEI.tolerancia ? 'ate-20' : 'acima-20';
  return {
    mensal: arredondar(porMes),
    estimouMensal: !(mensal > 0),
    limite,
    comTolerancia: arredondar(limite * (1 + MEI.tolerancia)),
    projetado,
    falta: arredondar(limite - projetado),
    fracao,
    faixa,
    mesPassa,
    jaPassou,
  };
}

/** Quantos meses de atividade o faturamento informado cobre (de janeiro ou da abertura até mesAte). */
export function mesesFaturando(mesAbertura, mesAte) {
  const inicio = mesValido(mesAbertura) ? mesAbertura : 1;
  return Math.max(0, mesAte - inicio + 1);
}

/** Anexo do Simples de cada atividade, para a conta de ME. */
function anexoDe(atividade) {
  return atividade === 'comercio' ? 'I' : 'III';
}

/** Alíquota efetiva de um anexo (I e II vêm de SIMPLES_COMERCIO_INDUSTRIA; III e V de impostos.js). */
export function aliquotaAnexo(rbt12, anexo) {
  if (anexo === 'III' || anexo === 'V') return aliquotaEfetivaSimples(rbt12, anexo);
  const tabela = SIMPLES_COMERCIO_INDUSTRIA[anexo];
  if (rbt12 > SIMPLES.limiteAnual) return null;
  const i = tabela.findIndex((f) => rbt12 <= f.ate);
  const f = tabela[i];
  return {
    aliquotaEfetiva: rbt12 > 0 ? (rbt12 * f.aliquota - f.deduzir) / rbt12 : f.aliquota,
    aliquotaNominal: f.aliquota,
    deduzir: f.deduzir,
    faixa: i + 1,
  };
}

/**
 * Estimativa do imposto sobre o excesso de quem passou do limite em até 20%: o excesso paga as
 * alíquotas do Simples (1ª faixa do anexo da atividade), numa guia só, junto com o DAS de janeiro.
 */
export function impostoSobreExcesso(excesso, atividade) {
  if (!(excesso > 0)) return 0;
  const a = aliquotaAnexo(0, anexoDe(atividade));
  return arredondar(excesso * a.aliquotaNominal);
}

/**
 * Quem passa mais de 20%: estimativa mínima do imposto de microempresa sobre tudo o que faturou no
 * período (1ª faixa do anexo da atividade; serviço com fator R, anexo III), menos os DAS já pagos.
 * Não inclui juros e multa.
 */
export function impostoRetroativo(total, atividade, mesesDeDas) {
  const a = aliquotaAnexo(0, anexoDe(atividade));
  return arredondar(Math.max(0, total * a.aliquotaNominal - dasMei(atividade) * mesesDeDas));
}

/**
 * MEI ou ME? Quanto sairia por mês como microempresa no Simples, com o faturamento médio informado.
 * - Comércio e indústria: Anexo I (comércio) sobre o faturamento.
 * - Serviços (e "os dois", contado todo como serviço, a conta mais cautelosa): o menor entre
 *   Anexo III com pró-labore de 28% do faturamento (o fator R) e Anexo V com pró-labore de um
 *   salário mínimo. O pró-labore paga 11% de INSS.
 * - Mais o contador, que a ME precisa e o MEI não.
 * O pró-labore em si não é custo (é o seu salário); só o INSS dele entra.
 */
export function meiOuMe({ atividade, faturado = 0, mesAbertura = null, mesAte = 12, extra = 0, contador = 0, mensal = null }) {
  // Média: o que já entrou ÷ meses; com um trabalho em vista, (faturado + em vista) ÷ meses de MEI no ano.
  // Quem ainda vai abrir informa direto quanto espera por mês.
  const meses = extra > 0 ? mesesNoAno(mesAbertura) : mesesFaturando(mesAbertura, mesAte);
  const mediaMensal = mensal != null ? mensal : meses > 0 ? ((faturado || 0) + (extra > 0 ? extra : 0)) / meses : 0;
  const rbt12 = arredondar(mediaMensal * 12);
  const das = dasMei(atividade);
  if (!(mediaMensal > 0)) return null;

  const opcoes = [];
  if (atividade === 'comercio') {
    const a = aliquotaAnexo(rbt12, 'I');
    if (!a) return null;
    opcoes.push(montarOpcao('I', a, mediaMensal, SALARIO_MINIMO));
  } else {
    const a3 = aliquotaAnexo(rbt12, 'III');
    const a5 = aliquotaAnexo(rbt12, 'V');
    if (!a3 || !a5) return null;
    opcoes.push(montarOpcao('III', a3, mediaMensal, Math.max(SALARIO_MINIMO, mediaMensal * SIMPLES.fatorRMinimo)));
    opcoes.push(montarOpcao('V', a5, mediaMensal, SALARIO_MINIMO));
  }
  const melhor = opcoes.reduce((x, y) => (y.impostos < x.impostos ? y : x));
  const me = arredondar(melhor.impostos + (contador || 0));
  return {
    mediaMensal: arredondar(mediaMensal),
    mesesBase: mensal != null ? null : meses,
    rbt12,
    mei: das,
    me,
    contador: contador || 0,
    ...melhor,
    opcoes,
    diferenca: arredondar(me - das),
    anualMediaPassaLimite: rbt12 > MEI.limiteAnual,
  };
}

function montarOpcao(anexo, a, media, proLabore) {
  const simples = arredondar(media * a.aliquotaEfetiva);
  const inss = inssProLabore(proLabore).valor;
  return {
    anexo,
    aliquotaEfetiva: a.aliquotaEfetiva,
    simples,
    proLabore: arredondar(proLabore),
    inssProLabore: inss,
    impostos: arredondar(simples + inss),
  };
}

/* ---------------------------------------------------------------------------------------------- */
/* Calendário: o .ics com os lembretes do DAS (todo mês) e da declaração anual (DASN-SIMEI).       */
/* ---------------------------------------------------------------------------------------------- */

const doisDigitos = (n) => String(n).padStart(2, '0');
const dataIcs = (d) => `${d.getFullYear()}${doisDigitos(d.getMonth() + 1)}${doisDigitos(d.getDate())}`;

/**
 * Quem ainda vai abrir: espera faturar `mensal` por mês. Compara 12 meses com o limite anual.
 * folgaMensal: quanto ainda cabe por mês (R$ 6.750 − mensal).
 */
export function simularNovo({ mensal = 0 }) {
  const t = termometroMei({ faturado: arredondar(mensal * 12), mesAbertura: null, mesAte: 12 });
  return { ...t, mensal, folgaMensal: arredondar(MEI.limiteMensalProporcional - mensal) };
}

/**
 * Primeiro DAS a pagar a partir de hoje. O DAS de um mês vence no dia 20 do mês seguinte, então
 * quem abriu (ou vai abrir) neste mês só paga o primeiro no dia 20 do mês que vem.
 * @param {{hoje: Date, mesAbertura?: number, novo?: boolean}} p mesAbertura: mês de abertura em ANO
 */
export function primeiroDas({ hoje, mesAbertura = null, novo = false }) {
  let desde = hoje;
  let abertura = null;
  if (novo) abertura = new Date(hoje.getFullYear(), hoje.getMonth(), 1);
  else if (mesValido(mesAbertura)) abertura = new Date(ANO, mesAbertura - 1, 1);
  if (abertura) {
    const minimo = new Date(abertura.getFullYear(), abertura.getMonth() + 1, 1);
    if (minimo > desde) desde = minimo;
  }
  return proximoDia(desde, MEI_PRAZOS.diaDas);
}

/** Se o vencimento cai no sábado ou domingo, o dia útil seguinte (feriados não entram na conta). */
export function diaUtil(data) {
  const d = new Date(data);
  while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1);
  return d;
}

/** Próximo dia `dia` do mês a partir de hoje (hoje conta). */
export function proximoDia(hoje, dia) {
  const d = new Date(hoje.getFullYear(), hoje.getMonth(), dia);
  if (d < new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate())) d.setMonth(d.getMonth() + 1);
  return d;
}

/** Próxima data da declaração anual (dia/mês de MEI_PRAZOS) a partir de hoje. */
export function proximaDeclaracao(hoje) {
  const { dia, mes } = MEI_PRAZOS.declaracao;
  let d = new Date(hoje.getFullYear(), mes - 1, dia);
  if (d < new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate())) d = new Date(hoje.getFullYear() + 1, mes - 1, dia);
  return d;
}

/** Escapa texto do iCalendar (RFC 5545, 3.3.11). */
function escaparIcs(texto) {
  return texto.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
}

/** Dobra linhas com mais de 75 bytes (RFC 5545, 3.1), sem partir um caractere UTF-8 no meio. */
export function dobrarLinha(linha) {
  const partes = [];
  let atual = '';
  let bytes = 0;
  for (const ch of linha) {
    const b = new TextEncoder().encode(ch).length;
    const limite = partes.length === 0 ? 75 : 74; // as linhas seguintes começam com um espaço
    if (bytes + b > limite) {
      partes.push(atual);
      atual = '';
      bytes = 0;
    }
    atual += ch;
    bytes += b;
  }
  partes.push(atual);
  return partes.join('\r\n ');
}

const URL_PAGINA = 'https://tools.rascunhos.app/mei/';
const DTSTAMP = '20261208T000000Z'; // fixo: o arquivo é o mesmo para todo mundo, e importar de novo não duplica

function evento({ uid, inicio, rrule, resumo, descricao, alarmes }) {
  const fim = new Date(inicio.getFullYear(), inicio.getMonth(), inicio.getDate() + 1);
  return [
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${DTSTAMP}`,
    `DTSTART;VALUE=DATE:${dataIcs(inicio)}`,
    `DTEND;VALUE=DATE:${dataIcs(fim)}`,
    `RRULE:${rrule}`,
    `SUMMARY:${escaparIcs(resumo)}`,
    `DESCRIPTION:${escaparIcs(descricao)}`,
    `URL:${URL_PAGINA}`,
    'TRANSP:TRANSPARENT',
    ...alarmes.flatMap((gatilho) => [
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${escaparIcs(resumo)}`,
      `TRIGGER:${gatilho}`,
      'END:VALARM',
    ]),
    'END:VEVENT',
  ];
}

/** Texto das regras dos prazos (o mesmo na página, no .ics e no link do Google Agenda). */
export function textoDas(atividade) {
  const valor = atividade ? ` Em ${ANO}, o seu é de R$ ${dasMei(atividade).toFixed(2).replace('.', ',')} (${ATIVIDADES[atividade].nome}); o valor muda todo ano, com o salário mínimo.` : '';
  return `O DAS do MEI vence todo dia ${MEI_PRAZOS.diaDas}. ${MEI_PRAZOS.textoDiaNaoUtil}${valor} Gere a guia no app MEI ou em gov.br/mei.`;
}
export function textoDeclaracao() {
  return `Prazo da declaração anual do MEI (DASN-SIMEI) sobre o faturamento do ano anterior: até ${MEI_PRAZOS.declaracao.dia} de ${MESES[MEI_PRAZOS.declaracao.mes - 1]}. Faça em gov.br/mei. Atrasar dá multa.`;
}

/**
 * O arquivo .ics, com dois eventos de dia inteiro que se repetem:
 *  - DAS: todo mês no dia de pagar (o dia 20 ou, no fim de semana, a segunda seguinte), com aviso
 *    na véspera e no dia, às 9h;
 *  - DASN-SIMEI: todo ano no último dia do prazo, com aviso 1 mês antes, 1 semana antes e na véspera.
 * As linhas terminam em CRLF, como pede a RFC 5545.
 */
/**
 * Regra do DAS: o primeiro dia de segunda a sexta entre 20 e 22, ou seja, o dia 20 ou, se cair
 * no sábado ou no domingo, a segunda-feira seguinte. Feriados ficam de fora (o texto avisa).
 */
const d0 = MEI_PRAZOS.diaDas;
export const RRULE_DAS = `FREQ=MONTHLY;BYMONTHDAY=${d0},${d0 + 1},${d0 + 2};BYDAY=MO,TU,WE,TH,FR;BYSETPOS=1`;

export function gerarIcs({ hoje = new Date(), atividade = null, inicioDas = null } = {}) {
  const linhas = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//rascunhos//Calculadora do MEI//PT-BR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:MEI: DAS e declaração anual',
    ...evento({
      uid: 'das-mei-mensal@tools.rascunhos.app',
      inicio: diaUtil(inicioDas ?? proximoDia(hoje, MEI_PRAZOS.diaDas)),
      rrule: RRULE_DAS,
      resumo: 'Pagar o DAS do MEI',
      descricao: `${textoDas(atividade)}\n${URL_PAGINA}`,
      alarmes: ['-PT15H', 'PT9H'],
    }),
    ...evento({
      uid: 'dasn-simei-anual@tools.rascunhos.app',
      inicio: proximaDeclaracao(hoje),
      rrule: `FREQ=YEARLY;BYMONTH=${MEI_PRAZOS.declaracao.mes};BYMONTHDAY=${MEI_PRAZOS.declaracao.dia}`,
      resumo: 'Último dia da declaração anual do MEI (DASN-SIMEI)',
      descricao: `${textoDeclaracao()}\n${URL_PAGINA}`,
      alarmes: ['-P30DT15H', '-P6DT15H', '-PT15H'],
    }),
    'END:VCALENDAR',
  ];
  return linhas.map(dobrarLinha).join('\r\n') + '\r\n';
}

/** Link "Adicionar ao Google Agenda" (o app do Google no Android não abre .ics). Só navegação. */
export function linkGoogleAgenda(tipo, { hoje = new Date(), atividade = null, inicioDas = null } = {}) {
  const das = tipo === 'das';
  const inicio = das ? diaUtil(inicioDas ?? proximoDia(hoje, MEI_PRAZOS.diaDas)) : proximaDeclaracao(hoje);
  const fim = new Date(inicio.getFullYear(), inicio.getMonth(), inicio.getDate() + 1);
  const p = new URLSearchParams({
    action: 'TEMPLATE',
    text: das ? 'Pagar o DAS do MEI' : 'Último dia da declaração anual do MEI (DASN-SIMEI)',
    dates: `${dataIcs(inicio)}/${dataIcs(fim)}`,
    recur: das
      ? `RRULE:${RRULE_DAS}`
      : `RRULE:FREQ=YEARLY;BYMONTH=${MEI_PRAZOS.declaracao.mes};BYMONTHDAY=${MEI_PRAZOS.declaracao.dia}`,
    details: `${das ? textoDas(atividade) : textoDeclaracao()} ${URL_PAGINA}`,
  });
  return `https://calendar.google.com/calendar/render?${p}`;
}


