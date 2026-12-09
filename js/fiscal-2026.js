/**
 * fiscal-2026.js: todos os números oficiais de 2026 que as ferramentas usam, num lugar só.
 *
 *   import { SALARIO_MINIMO, INSS_EMPREGADO, IRRF, SIMPLES, MEI, CONFERIDO_EM_TEXTO } from '/js/fiscal-2026.js';
 *
 * As contas com estes números (INSS, IRRF, Simples, MEI) ficam em js/impostos.js.
 *
 * Regra: nenhum número daqui vem de memória. Cada um tem ao lado a fonte oficial e a data em que
 * foi conferido. Ao atualizar para outro ano, crie fiscal-2027.js com as fontes novas e troque o
 * import em impostos.js; não edite estes valores no lugar.
 *
 * Todas as consultas abaixo foram feitas em 08/12/2026.
 */

/** Data da conferência, para o rodapé: "Valores de 2026, conferidos em 08/12/2026." */
export const CONFERIDO_EM = '2026-12-08';
export const CONFERIDO_EM_TEXTO = '08/12/2026';
export const ANO = 2026;

/*
 * Salário mínimo nacional.
 * Fonte: Decreto nº 12.797, de 23/12/2025, art. 1º: "A partir de 1º de janeiro de 2026, o valor do
 * salário mínimo será de R$ 1.621,00".
 * https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2025/decreto/d12797.htm (consultado em 08/12/2026)
 */
export const SALARIO_MINIMO = 1621.0;

/*
 * INSS do segurado empregado, empregado doméstico e trabalhador avulso: alíquotas progressivas,
 * cada uma só sobre a parte do salário dentro da faixa.
 * Fonte: tabela do INSS para 2026, com base na Portaria Interministerial MPS/MF nº 13, de 09/01/2026,
 * a partir da competência janeiro de 2026.
 * https://www.gov.br/inss/pt-br/direitos-e-deveres/inscricao-e-contribuicao/tabela-de-contribuicao-mensal
 * (consultado em 08/12/2026). O texto da portaria no Diário Oficial não abriu na consulta; os números
 * vêm da página do INSS que a cita.
 */
export const INSS_EMPREGADO = Object.freeze([
  { ate: 1621.0, aliquota: 0.075 }, // até R$ 1.621,00: 7,5%
  { ate: 2902.84, aliquota: 0.09 }, // de R$ 1.621,01 a R$ 2.902,84: 9%
  { ate: 4354.27, aliquota: 0.12 }, // de R$ 2.902,85 a R$ 4.354,27: 12%
  { ate: 8475.55, aliquota: 0.14 }, // de R$ 4.354,28 a R$ 8.475,55: 14%
]);

/*
 * Teto do INSS (limite máximo do salário de contribuição) em 2026: R$ 8.475,55.
 * Fonte: a mesma página do INSS (fim da última faixa e teto do contribuinte individual), consultada
 * em 08/12/2026.
 */
export const TETO_INSS = 8475.55;

/*
 * Contribuinte individual (sócio que recebe pró-labore).
 * - 20% é a alíquota do contribuinte individual: Lei 8.212/1991, art. 21, caput.
 *   https://www.planalto.gov.br/ccivil_03/leis/l8212cons.htm (consultado em 08/12/2026)
 * - Quando presta serviço a empresa, desconta 45% da contribuição da empresa, limitado a 9% do
 *   salário de contribuição (Lei 8.212/1991, art. 30, §4º): 20% − 9% = 11%, retidos pela empresa
 *   (Lei 10.666/2003, art. 4º, https://www.planalto.gov.br/ccivil_03/leis/2003/l10.666.htm).
 *   Nenhuma página oficial consultada escreve "11%" com todas as letras: o número sai da conta
 *   desses dois artigos, que é a prática usada para pró-labore.
 * - Base limitada ao teto (TETO_INSS).
 */
export const INSS_CONTRIBUINTE_INDIVIDUAL = 0.2;
export const INSS_PRO_LABORE = 0.11;

/*
 * FGTS: 8% da remuneração, depositado pelo empregador.
 * Fonte: Lei 8.036/1990, art. 15, caput (redação da Lei 14.438/2022).
 * https://www.planalto.gov.br/ccivil_03/leis/l8036consol.htm (consultado em 08/12/2026)
 */
export const FGTS = 0.08;

/*
 * IRRF mensal (pessoa física) em 2026.
 * Tabela progressiva: Receita Federal, "Tributação de 2026" (base: Lei 15.191/2025, a mesma tabela de
 * maio de 2025). https://www.gov.br/receitafederal/pt-br/assuntos/meu-imposto-de-renda/tabelas/2026
 * (consultado em 08/12/2026).
 */
export const IRRF = Object.freeze({
  faixas: Object.freeze([
    { ate: 2428.8, aliquota: 0, deduzir: 0 }, // até R$ 2.428,80: isento
    { ate: 2826.65, aliquota: 0.075, deduzir: 182.16 }, // até R$ 2.826,65: 7,5%, deduz R$ 182,16
    { ate: 3751.05, aliquota: 0.15, deduzir: 394.16 }, // até R$ 3.751,05: 15%, deduz R$ 394,16
    { ate: 4664.68, aliquota: 0.225, deduzir: 675.49 }, // até R$ 4.664,68: 22,5%, deduz R$ 675,49
    { ate: Infinity, aliquota: 0.275, deduzir: 908.73 }, // acima: 27,5%, deduz R$ 908,73
  ]),
  // Dedução mensal por dependente: R$ 189,59 (mesma página da Receita, consultada em 08/12/2026).
  dependente: 189.59,
  // Desconto simplificado mensal: R$ 607,20, no lugar das deduções legais (mesma página).
  descontoSimplificado: 607.2,

  /*
   * Redução do imposto mensal a partir de janeiro de 2026: Lei 15.270, de 26/11/2025, que acrescenta
   * o art. 3º-A à Lei 9.250/1995.
   * https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2025/lei/L15270.htm (consultado em 08/12/2026)
   * - rendimentos tributáveis até R$ 5.000,00: redução de até R$ 312,89, "de modo que o imposto
   *   devido seja zero";
   * - de R$ 5.000,01 a R$ 7.350,00: redução = R$ 978,62 − (0,133145 × rendimentos tributáveis);
   * - acima de R$ 7.350,00: sem redução;
   * - a redução não passa do imposto calculado pela tabela (§1º): o imposto nunca fica negativo.
   * O limite e a fórmula usam os rendimentos tributáveis do mês (o bruto), não a base depois das
   * deduções. É o que faz o exemplo oficial da Receita (rendimento de R$ 6.000: tabela sobre a base
   * de R$ 5.392,80, redução sobre R$ 6.000):
   * https://www.gov.br/receitafederal/pt-br/assuntos/noticias/2025/dezembro/receita-federal-orienta-fontes-pagadoras-e-contribuintes-a-calcular-a-reducao-do-imposto-de-renda-a-partir-de-1o-de-janeiro-de-2026
   */
  reducao: Object.freeze({
    isencaoAte: 5000.0,
    maximaAteIsencao: 312.89,
    fimDaReducao: 7350.0,
    constante: 978.62,
    fator: 0.133145,
  }),
});

/*
 * Simples Nacional: anexos III e V da LC 123/2006 (redação da LC 155/2016).
 * Fonte: https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp155.htm (anexos), consultado em 08/12/2026.
 * Alíquota efetiva (LC 123, art. 18, §1º-A): (RBT12 × alíquota nominal − parcela a deduzir) / RBT12,
 * em que RBT12 é a receita bruta dos 12 meses anteriores.
 * https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp123.htm (consultado em 08/12/2026)
 */
export const SIMPLES = Object.freeze({
  anexos: Object.freeze({
    III: Object.freeze([
      { ate: 180000.0, aliquota: 0.06, deduzir: 0 },
      { ate: 360000.0, aliquota: 0.112, deduzir: 9360.0 },
      { ate: 720000.0, aliquota: 0.135, deduzir: 17640.0 },
      { ate: 1800000.0, aliquota: 0.16, deduzir: 35640.0 },
      { ate: 3600000.0, aliquota: 0.21, deduzir: 125640.0 },
      { ate: 4800000.0, aliquota: 0.33, deduzir: 648000.0 },
    ]),
    V: Object.freeze([
      { ate: 180000.0, aliquota: 0.155, deduzir: 0 },
      { ate: 360000.0, aliquota: 0.18, deduzir: 4500.0 },
      { ate: 720000.0, aliquota: 0.195, deduzir: 9900.0 },
      { ate: 1800000.0, aliquota: 0.205, deduzir: 17100.0 },
      { ate: 3600000.0, aliquota: 0.23, deduzir: 62100.0 },
      { ate: 4800000.0, aliquota: 0.305, deduzir: 540000.0 },
    ]),
  }),
  /*
   * Fator R (LC 123, art. 18, §5º-J e §5º-M): atividades do Anexo V vão para o Anexo III quando
   * folha de salários dos 12 meses ÷ RBT12 ≥ 28%. A folha (§24) inclui salários, pró-labore,
   * a contribuição patronal previdenciária (CPP) e o FGTS efetivamente recolhidos nos 12 meses.
   * https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp123.htm (consultado em 08/12/2026)
   */
  fatorRMinimo: 0.28,
  // Teto de receita bruta anual do Simples (fim da 6ª faixa dos anexos).
  limiteAnual: 4800000.0,
});

/*
 * MEI em 2026.
 * DAS mensal: Receita Federal, Portal do Simples Nacional, "MEI - atualização de valores devidos em
 * 2026" (02/01/2026): "R$ 81,05 de INSS (5% do valor do salário-mínimo, de R$ 1.621,00)", "R$ 1,00 de
 * ICMS" e "R$ 5,00 de ISS", cada um "caso seja contribuinte deste imposto".
 * https://www8.receita.fazenda.gov.br/simplesnacional/Noticias/NoticiaCompleta.aspx?id=c3b2044c-ff97-432a-b33c-ecf2a3df6dc3
 * (consultado em 08/12/2026). A página oficial dá as parcelas, não os totais: os totais abaixo são a
 * soma delas.
 */
export const MEI = Object.freeze({
  das: Object.freeze({
    inss: 81.05, // 5% de R$ 1.621,00
    icms: 1.0,
    iss: 5.0,
    // Totais por atividade (soma das parcelas oficiais):
    comercioIndustria: 82.05, // INSS + ICMS
    servicos: 86.05, // INSS + ISS
    comercioServicos: 87.05, // INSS + ICMS + ISS
  }),
  /*
   * Limite de receita bruta: R$ 81.000,00 por ano-calendário (LC 123, art. 18-A, §1º, redação da
   * LC 188/2021). Continua valendo em 2026: a LC 238/2026 sobe o limite só a partir de 2027
   * (R$ 110.000,00) e 2028 (R$ 140.000,00), condicionado à lei orçamentária.
   * https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp123.htm e
   * https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp238.htm (consultados em 08/12/2026)
   * Página do governo que confirma o teto de 2026: https://www.gov.br/empresas-e-negocios/pt-br/empreendedor/servicos-para-mei/quero-crescer-desenquadramento/quer-deixar-de-ser-mei-ou-descumpriu-alguma-das-condicoes-como-mei
   */
  limiteAnual: 81000.0,
  /*
   * No ano em que abriu, o limite é R$ 6.750,00 vezes o número de meses entre o início da atividade e
   * o fim do ano, contando o mês da abertura inteiro (LC 123, art. 18-A, §2º).
   */
  limiteMensalProporcional: 6750.0,
  /*
   * Tolerância de 20% (LC 123, art. 18-A, §7º, III, e §10): passou do limite em até 20%, sai do MEI
   * a partir de 1º de janeiro do ano seguinte e paga a diferença sobre o excesso numa guia só, sem
   * multa; passou mais de 20%, o desenquadramento volta a 1º de janeiro do próprio ano (no ano da
   * abertura, à data de abertura).
   */
  tolerancia: 0.2,
});

/*
 * PLR (participação nos lucros ou resultados): tributação exclusiva na fonte, tabela anual própria,
 * separada do salário. Fonte: Receita Federal, "Tributação de 2026", seção "Participação nos Lucros
 * ou Resultados", tabela "PLR anual" com vigência "a partir de maio de 2025" (a mais recente da
 * página; não há tabela de PLR com título 2026). Sobre a PLR não há INSS nem FGTS.
 * https://www.gov.br/receitafederal/pt-br/assuntos/meu-imposto-de-renda/tabelas/2026
 * (consultado em 08/12/2026). Acrescentado pela ferramenta /clt-x-pj.
 */
export const PLR = Object.freeze({
  faixas: Object.freeze([
    { ate: 8214.4, aliquota: 0, deduzir: 0 }, // até R$ 8.214,40: isento
    { ate: 9922.28, aliquota: 0.075, deduzir: 616.08 },
    { ate: 13167.0, aliquota: 0.15, deduzir: 1360.25 },
    { ate: 16380.38, aliquota: 0.225, deduzir: 2347.78 },
    { ate: Infinity, aliquota: 0.275, deduzir: 3166.8 },
  ]),
});

/*
 * Simples Nacional: anexos I (comércio) e II (indústria) da LC 123/2006, redação da LC 155/2016.
 * Fonte: https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp155.htm (anexos I e II), consultado em
 * 08/12/2026. Mesma regra de alíquota efetiva dos anexos III e V (SIMPLES, acima).
 * Acrescentado pela calculadora do MEI (/mei), para a conta "MEI ou ME?" de quem vende.
 */
export const SIMPLES_COMERCIO_INDUSTRIA = Object.freeze({
  I: Object.freeze([
    { ate: 180000.0, aliquota: 0.04, deduzir: 0 },
    { ate: 360000.0, aliquota: 0.073, deduzir: 5940.0 },
    { ate: 720000.0, aliquota: 0.095, deduzir: 13860.0 },
    { ate: 1800000.0, aliquota: 0.107, deduzir: 22500.0 },
    { ate: 3600000.0, aliquota: 0.143, deduzir: 87300.0 },
    { ate: 4800000.0, aliquota: 0.19, deduzir: 378000.0 },
  ]),
  II: Object.freeze([
    { ate: 180000.0, aliquota: 0.045, deduzir: 0 },
    { ate: 360000.0, aliquota: 0.078, deduzir: 5940.0 },
    { ate: 720000.0, aliquota: 0.1, deduzir: 13860.0 },
    { ate: 1800000.0, aliquota: 0.112, deduzir: 22500.0 },
    { ate: 3600000.0, aliquota: 0.147, deduzir: 85500.0 },
    { ate: 4800000.0, aliquota: 0.3, deduzir: 720000.0 },
  ]),
});

/*
 * Prazos do MEI. Fonte: Resolução CGSN nº 140/2018, texto vigente em 08/12/2026:
 * https://normas.receita.fazenda.gov.br/sijut2consulta/link.action?idAto=92278&visao=compilado
 * - DAS: art. 40, "até o dia 20 (vinte) do mês subsequente àquele em que houver sido auferida a
 *   receita bruta"; § 3º: sem expediente bancário no dia, vale "o dia útil imediatamente posterior".
 * - Declaração anual (DASN-SIMEI): art. 109, "até o último dia de maio de cada ano".
 * - Multa pela declaração atrasada: art. 118, mínimo de R$ 50,00 (§ 3º).
 * A resolução tem mudanças previstas para 01/01/2027 (Res. CGSN 190/2026 e 198/2026), não
 * aplicadas aqui.
 */
export const MEI_PRAZOS = Object.freeze({
  diaDas: 20,
  textoDiaNaoUtil: 'Se o dia 20 cair em fim de semana ou feriado, dá para pagar no dia útil seguinte.',
  declaracao: Object.freeze({ dia: 31, mes: 5 }),
  multaMinimaDeclaracao: 50.0,
});

/*
 * Limite do MEI depois de 2026 (só para avisar; as contas de 2026 usam MEI.limiteAnual).
 * LC 238, de 21/10/2026: R$ 110.000,00 no ano-calendário de 2027 (art. 2º) e R$ 140.000,00 a partir
 * de 2028 (art. 1º), se a renúncia de receita constar das leis orçamentárias (art. 3º).
 * https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp238.htm (consultado em 08/12/2026)
 */
export const MEI_LIMITE_FUTURO = Object.freeze({ 2027: 110000.0, 2028: 140000.0 });

/*
 * Seguro-desemprego em 2026 (acrescentado pela calculadora de rescisão, /rescisao).
 * Valor da parcela pela média dos salários dos 3 últimos meses (Lei 7.998/1990, art. 5º; fórmula da
 * Resolução CODEFAT nº 957/2022), com as faixas reajustadas pelo INPC de 2025 (3,90%), vigentes desde
 * 11/01/2026. Nenhuma parcela é menor que o salário mínimo.
 * Fonte: Ministério do Trabalho e Emprego, "MTE reajusta valores do benefício Seguro-Desemprego"
 * (12/01/2026), https://www.gov.br/trabalho-e-emprego/pt-br/noticias-e-conteudo/2026/janeiro/mte-reajusta-valores-do-beneficio-seguro-desemprego
 * e https://agenciagov.ebc.com.br/noticias/202601/mte-reajusta-valores-do-beneficio-seguro-desemprego
 * (consultados em 09/12/2026).
 * - média até R$ 2.222,17: média × 0,8;
 * - de R$ 2.222,18 a R$ 3.703,99: R$ 1.777,74 + 0,5 × (média − R$ 2.222,17);
 * - acima de R$ 3.703,99: R$ 2.518,65 (teto).
 *
 * Número de parcelas (Lei 7.998/1990, art. 3º, I, e art. 4º, §2º, redação da Lei 13.134/2015), pelos
 * meses trabalhados com carteira nos 36 meses antes da dispensa:
 * https://www.planalto.gov.br/ccivil_03/leis/l7998.htm (consultado em 09/12/2026)
 * - 1ª vez: precisa de 12 meses nos últimos 18; 12 a 23 meses: 4 parcelas; 24 ou mais: 5;
 * - 2ª vez: precisa de 9 meses nos últimos 12; 9 a 11 meses: 3; 12 a 23: 4; 24 ou mais: 5;
 * - 3ª vez em diante: precisa ter trabalhado nos 6 meses antes da dispensa; 6 a 11: 3; 12 a 23: 4; 24+: 5.
 * Prazo para pedir: do 7º ao 120º dia depois da dispensa (Resolução CODEFAT nº 467/2005, art. 14).
 */
export const SEGURO_DESEMPREGO = Object.freeze({
  faixa1Ate: 2222.17,
  faixa1Fator: 0.8,
  faixa2Ate: 3703.99,
  faixa2Base: 1777.74,
  faixa2Fator: 0.5,
  teto: 2518.65,
  piso: SALARIO_MINIMO,
  // [mínimo de meses para ter direito, faixas de parcelas: { de, parcelas }], por vez que pede (1, 2, 3+).
  parcelas: Object.freeze({
    1: Object.freeze({ minimo: 12, faixas: [{ de: 12, parcelas: 4 }, { de: 24, parcelas: 5 }] }),
    2: Object.freeze({ minimo: 9, faixas: [{ de: 9, parcelas: 3 }, { de: 12, parcelas: 4 }, { de: 24, parcelas: 5 }] }),
    3: Object.freeze({ minimo: 6, faixas: [{ de: 6, parcelas: 3 }, { de: 12, parcelas: 4 }, { de: 24, parcelas: 5 }] }),
  }),
  pedirDoDia: 7,
  pedirAteDia: 120,
});

/*
 * Rescisão do contrato de trabalho (acrescentado pela calculadora de rescisão, /rescisao).
 * CLT (Decreto-Lei 5.452/1943), https://www.planalto.gov.br/ccivil_03/decreto-lei/del5452.htm, e Lei
 * 12.506/2011, https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2011/lei/l12506.htm (consultados em
 * 09/12/2026):
 * - prazo para pagar: 10 dias contados do término do contrato (CLT, art. 477, §6º); atrasou, multa de
 *   um salário (§8º);
 * - aviso prévio: 30 dias, mais 3 por ano completo na empresa, até 60 a mais (90 no total)
 *   (Lei 12.506/2011, art. 1º); o tempo do aviso indenizado conta como tempo de serviço (CLT, art.
 *   487, §1º); quem pede demissão e não cumpre pode ter descontado o salário do prazo (art. 487, §2º);
 * - acordo (art. 484-A): metade do aviso indenizado e da multa do FGTS (20%), saque de até 80% do
 *   FGTS, sem seguro-desemprego;
 * - contrato com prazo (experiência) encerrado antes pela empresa: metade do que receberia até o fim
 *   (art. 479); pelo empregado: indeniza o prejuízo da empresa, até esse mesmo valor (art. 480);
 * - 13º: mês com 15 dias ou mais de trabalho conta inteiro (Lei 4.090/1962, art. 1º, §2º); 1ª parcela
 *   até 30/11 e 2ª até 20/12 (Lei 4.749/1965, arts. 1º e 2º);
 *   https://www.planalto.gov.br/ccivil_03/leis/l4090.htm e https://www.planalto.gov.br/ccivil_03/leis/l4749.htm
 * - férias: proporcionais contam o mês com mais de 14 dias (CLT, art. 146, parágrafo único); fora do
 *   prazo de concessão, pagas em dobro (art. 137); +1/3 (Constituição, art. 7º, XVII);
 * - FGTS: multa de 40% na dispensa sem justa causa (Lei 8.036/1990, art. 18, §1º); 8% também sobre o
 *   aviso prévio indenizado (TST, Súmula 305); quem aderiu ao saque-aniversário saca só a multa
 *   (Lei 8.036/1990, art. 20-D, redação da Lei 13.932/2019).
 */
export const RESCISAO = Object.freeze({
  prazoPagamentoDias: 10,
  avisoBaseDias: 30,
  avisoPorAno: 3,
  avisoMaximoDias: 90,
  multaFgts: 0.4,
  multaFgtsAcordo: 0.2,
  saqueFgtsAcordo: 0.8,
  diasMesComercial: 30,
  minimoDiasMes13: 15,
  minimoDiasMesFerias: 15,
  // 13º: 1ª parcela até 30/11; 2ª até 20/12.
  primeiraParcela13: Object.freeze({ dia: 30, mes: 11 }),
  segundaParcela13: Object.freeze({ dia: 20, mes: 12 }),
});

/*
 * Vale-transporte: o empregador paga o que passar de 6% do salário básico; o resto (até 6%) pode ser
 * descontado do empregado. Fonte: Lei 7.418/1985, art. 4º, parágrafo único: "a ajuda de custo
 * equivalente à parcela que exceder a 6% (seis por cento) de seu salário básico".
 * https://www.planalto.gov.br/ccivil_03/leis/l7418.htm (consultado em 09/12/2026)
 * Acrescentado pela calculadora de salário líquido (/salario-liquido).
 */
export const VALE_TRANSPORTE_MAXIMO = 0.06;

/*
 * Encargos da empresa sobre a folha, para a estimativa de "quanto o salário custa para a empresa".
 * - Empresa fora do Simples: 20% de contribuição patronal sobre as remunerações (Lei 8.212/1991,
 *   art. 22, I) e RAT de 1%, 2% ou 3% conforme o risco da atividade (art. 22, II, alíneas a, b e c).
 *   https://www.planalto.gov.br/ccivil_03/leis/l8212cons.htm (consultado em 09/12/2026)
 *   Fora daqui ficam as contribuições a terceiros (Sistema S, salário-educação), que variam pelo ramo.
 * - Empresa no Simples Nacional: a contribuição patronal (CPP) vem dentro da guia do Simples (LC 123,
 *   art. 13, VI), menos nas atividades do art. 18, §5º-C (anexo IV), e fica dispensada das
 *   contribuições a terceiros (art. 13, §3º).
 *   https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp123.htm (consultado em 09/12/2026)
 * A calculadora usa o RAT do meio (2%) só como estimativa. Acrescentado por /salario-liquido.
 */
export const ENCARGOS_EMPRESA = Object.freeze({
  patronal: 0.2,
  ratMinimo: 0.01,
  ratMedio: 0.02,
  ratMaximo: 0.03,
});
