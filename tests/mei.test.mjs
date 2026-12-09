// Testes da calculadora do MEI (mei/mei-contas.js), com os números de 2026 (js/fiscal-2026.js).
// Cada caso traz a conta feita à mão no comentário.
// Rode na raiz do repositório: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  custoMei,
  termometroMei,
  meiOuMe,
  impostoSobreExcesso,
  gerarIcs,
  dobrarLinha,
  linkGoogleAgenda,
  RRULE_DAS,
  projecaoMei,
  proximoDia,
  proximaDeclaracao,
  mesesFaturando,
  simularNovo,
  primeiroDas,
  diaUtil,
  impostoRetroativo,
} from '../mei/mei-contas.js';

test('DAS por atividade, o que compõe e o total no ano', () => {
  // Serviços: INSS 81,05 (5% de 1.621,00) + ISS 5,00 = 86,05; 12 boletos = 1.032,60
  const s = custoMei('servicos');
  assert.equal(s.mensal, 86.05);
  assert.deepEqual(s.partes.map((p) => [p.nome, p.valor]), [['INSS', 81.05], ['ISS', 5]]);
  assert.equal(s.ano, 1032.6);

  // Comércio: 81,05 + ICMS 1,00 = 82,05. Os dois: 81,05 + 1,00 + 5,00 = 87,05
  assert.equal(custoMei('comercio').mensal, 82.05);
  assert.equal(custoMei('ambos').mensal, 87.05);
  assert.equal(custoMei('ambos').partes.length, 3);

  // Abriu em março: 10 boletos (março a dezembro) × 86,05 = 860,50
  const m = custoMei('servicos', { mesAbertura: 3 });
  assert.equal(m.meses, 10);
  assert.equal(m.ano, 860.5);
});

test('abriu em março e faturou R$ 52.000 até outubro (a designer da persona)', () => {
  // Limite proporcional: 6.750 × 10 meses (março a dezembro) = 67.500
  // Sobra: 67.500 − 52.000 = 15.500; faltam novembro e dezembro: 15.500 ÷ 2 = 7.750 por mês
  // Usou 52.000 ÷ 67.500 = 77% → faixa "folga" (até 80%)
  const t = termometroMei({ faturado: 52000, mesAbertura: 3, mesAte: 10 });
  assert.equal(t.limite, 67500);
  assert.equal(t.restante, 15500);
  assert.equal(t.mesesRestantes, 2);
  assert.equal(t.porMes, 7750);
  assert.equal(t.situacao, 'dentro');
  assert.equal(t.faixa, 'folga');
  // Tolerância de 20%: 67.500 × 1,2 = 81.000
  assert.equal(t.comTolerancia, 81000);

  // E se pegar o trabalho de R$ 15.000 em novembro? 52.000 + 15.000 = 67.000 ≤ 67.500:
  // cabe, sobram 500 (250 por mês); 67.000 ÷ 67.500 = 99% → "perto"
  const c = termometroMei({ faturado: 52000, mesAbertura: 3, mesAte: 10, extra: 15000 });
  assert.equal(c.total, 67000);
  assert.equal(c.restante, 500);
  assert.equal(c.porMes, 250);
  assert.equal(c.situacao, 'dentro');
  assert.equal(c.faixa, 'perto');
});

test('abriu antes do ano e passou 15% do limite', () => {
  // Limite cheio: 81.000. 15% acima: 81.000 × 1,15 = 93.150 → excesso 12.150, dentro dos 20% (97.200)
  const t = termometroMei({ faturado: 93150, mesAbertura: null, mesAte: 12 });
  assert.equal(t.limite, 81000);
  assert.equal(t.comTolerancia, 97200);
  assert.equal(t.excesso, 12150);
  assert.equal(t.restante, -12150);
  assert.equal(t.situacao, 'ate-20');
  assert.equal(t.faixa, 'ate-20');
  assert.ok(Math.abs(t.excessoPct - 0.15) < 1e-9);
  assert.equal(t.porMes, 0);

  // Imposto sobre o excesso, 1ª faixa do anexo: serviços (anexo III, 6%): 12.150 × 6% = 729,00;
  // comércio (anexo I, 4%): 12.150 × 4% = 486,00
  assert.equal(impostoSobreExcesso(12150, 'servicos'), 729);
  assert.equal(impostoSobreExcesso(12150, 'comercio'), 486);
  assert.equal(impostoSobreExcesso(0, 'comercio'), 0);
});

test('passou 30% do limite: desenquadramento desde o começo', () => {
  // 81.000 × 1,30 = 105.300 > 97.200 → "acima-20"; excesso 24.300
  const t = termometroMei({ faturado: 105300, mesAte: 12 });
  assert.equal(t.situacao, 'acima-20');
  assert.equal(t.excesso, 24300);
  assert.ok(Math.abs(t.excessoPct - 0.3) < 1e-9);

  // No ano da abertura vale o limite proporcional: abriu em julho, 6 × 6.750 = 40.500;
  // 30% acima = 52.650 > 48.600 (40.500 × 1,2)
  const j = termometroMei({ faturado: 52650, mesAbertura: 7, mesAte: 12 });
  assert.equal(j.limite, 40500);
  assert.equal(j.comTolerancia, 48600);
  assert.equal(j.situacao, 'acima-20');
});

test('MEI ou ME: serviços com R$ 52.000 de março a outubro', () => {
  // 8 meses (março a outubro): média 52.000 ÷ 8 = 6.500 por mês; RBT12 = 78.000 (1ª faixa)
  // Anexo III (6%): 6.500 × 6% = 390,00; pró-labore 28% de 6.500 = 1.820,00; INSS 11% = 200,20
  //   → 590,20 de imposto
  // Anexo V (15,5%): 6.500 × 15,5% = 1.007,50; pró-labore de 1 salário mínimo (1.621,00),
  //   INSS 11% = 178,31 → 1.185,81. O III sai mais barato.
  // Com contador de 300: ME = 890,20 por mês; MEI = 86,05; diferença 804,15
  assert.equal(mesesFaturando(3, 10), 8);
  const r = meiOuMe({ atividade: 'servicos', faturado: 52000, mesAbertura: 3, mesAte: 10, contador: 300 });
  assert.equal(r.mediaMensal, 6500);
  assert.equal(r.mesesBase, 8); // a página diz em quantos meses a média se baseia
  assert.equal(r.rbt12, 78000);
  assert.equal(r.anexo, 'III');
  assert.equal(r.simples, 390);
  assert.equal(r.proLabore, 1820);
  assert.equal(r.inssProLabore, 200.2);
  assert.equal(r.opcoes.find((o) => o.anexo === 'V').impostos, 1185.81);
  assert.equal(r.me, 890.2);
  assert.equal(r.mei, 86.05);
  assert.equal(r.diferenca, 804.15);
});

test('MEI ou ME: comércio perto do limite, anexo I', () => {
  // 78.000 de janeiro a dezembro: média 6.500; anexo I 4%: 260,00; pró-labore de 1 salário
  // mínimo, INSS 178,31 → 438,31; contador 250 → 688,31
  const r = meiOuMe({ atividade: 'comercio', faturado: 78000, mesAte: 12, contador: 250 });
  assert.equal(r.anexo, 'I');
  assert.equal(r.simples, 260);
  assert.equal(r.inssProLabore, 178.31);
  assert.equal(r.me, 688.31);
  assert.equal(r.mei, 82.05);
  // Sem faturamento, não há comparação
  assert.equal(meiOuMe({ atividade: 'comercio', faturado: 0, mesAte: 12 }), null);
});

test('datas dos lembretes', () => {
  // Em 08/12/2026, o próximo DAS é em 20/12/2026; em 21/12/2026, 20/01/2027
  assert.deepEqual(proximoDia(new Date(2026, 11, 8), 20), new Date(2026, 11, 20));
  assert.deepEqual(proximoDia(new Date(2026, 11, 20), 20), new Date(2026, 11, 20));
  assert.deepEqual(proximoDia(new Date(2026, 11, 21), 20), new Date(2027, 0, 20));
  // Declaração: até 31 de maio; em 08/12/2026 a próxima é 31/05/2027; em 10/03/2027, 31/05/2027
  assert.deepEqual(proximaDeclaracao(new Date(2026, 11, 8)), new Date(2027, 4, 31));
  assert.deepEqual(proximaDeclaracao(new Date(2027, 2, 10)), new Date(2027, 4, 31));
  assert.deepEqual(proximaDeclaracao(new Date(2027, 5, 1)), new Date(2028, 4, 31));
});

test('o .ics é válido e tem as datas certas', () => {
  const ics = gerarIcs({ hoje: new Date(2026, 11, 8), atividade: 'servicos' });
  // Linhas em CRLF, nenhuma com mais de 75 bytes, nenhuma LF solta
  assert.ok(ics.endsWith('\r\n'));
  assert.ok(!/[^\r]\n/.test(ics), 'só CRLF');
  const linhas = ics.split('\r\n').slice(0, -1);
  for (const l of linhas) assert.ok(Buffer.byteLength(l, 'utf8') <= 75, `linha longa: ${l}`);
  // Desdobrando as linhas (RFC 5545, 3.1), as propriedades aparecem inteiras
  const desdobrado = ics.replace(/\r\n /g, '');
  assert.match(desdobrado, /^BEGIN:VCALENDAR\r\nVERSION:2\.0\r\nPRODID:/);
  assert.match(desdobrado, /END:VCALENDAR\r\n$/);
  assert.equal((desdobrado.match(/BEGIN:VEVENT/g) || []).length, 2);
  assert.equal((desdobrado.match(/END:VEVENT/g) || []).length, 2);
  assert.equal((desdobrado.match(/BEGIN:VALARM/g) || []).length, (desdobrado.match(/END:VALARM/g) || []).length);
  // DAS: 20/12/2026 é domingo, então começa na segunda, 21/12; repete no dia 20 ou na segunda seguinte
  assert.match(desdobrado, /DTSTART;VALUE=DATE:20261221\r\nDTEND;VALUE=DATE:20261222\r\nRRULE:FREQ=MONTHLY;BYMONTHDAY=20,21,22;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=1\r\n/);
  // Declaração: 31/05/2027, todo ano em 31 de maio
  assert.match(desdobrado, /DTSTART;VALUE=DATE:20270531\r\nDTEND;VALUE=DATE:20270601\r\nRRULE:FREQ=YEARLY;BYMONTH=5;BYMONTHDAY=31\r\n/);
  // O valor do DAS do serviço, com a vírgula escapada
  assert.match(desdobrado, /R\$ 86\\,05 \(serviços\)/);
  // Cada evento tem UID e DTSTAMP (obrigatórios)
  assert.equal((desdobrado.match(/\r\nUID:/g) || []).length, 2);
  assert.equal((desdobrado.match(/\r\nDTSTAMP:\d{8}T\d{6}Z/g) || []).length, 2);
});

test('o .ics de plano B (mei/lembretes-mei.ics) é o mesmo que a página gera, sem o valor', () => {
  // Gerado com gerarIcs({ hoje: 01/01/2026 }): DAS desde 20/01/2026 e declaração desde 31/05/2026,
  // para cobrir qualquer data de agora em diante. Os UIDs são os mesmos do botão: importar os dois
  // atualiza o lembrete em vez de duplicar.
  const arquivo = readFileSync(new URL('../mei/lembretes-mei.ics', import.meta.url), 'utf8');
  assert.equal(arquivo, gerarIcs({ hoje: new Date(2026, 0, 1) }));
  assert.match(arquivo, /DTSTART;VALUE=DATE:20260120/);
  assert.match(arquivo, /DTSTART;VALUE=DATE:20260531/);
  assert.doesNotMatch(arquivo, /R\$ 8/);
});

test('primeiro DAS: quem abre no mês só paga no dia 20 do mês seguinte', () => {
  // Hoje 09/12/2026, MEI antigo: próximo DAS em 20/12/2026 (domingo → pode pagar segunda, 21/12)
  const hoje = new Date(2026, 11, 9);
  assert.deepEqual(primeiroDas({ hoje }), new Date(2026, 11, 20));
  assert.deepEqual(diaUtil(new Date(2026, 11, 20)), new Date(2026, 11, 21));
  assert.deepEqual(diaUtil(new Date(2026, 11, 21)), new Date(2026, 11, 21));
  // Abriu em dezembro de 2026 (ou vai abrir agora): o DAS de dezembro vence em 20/01/2027
  assert.deepEqual(primeiroDas({ hoje, mesAbertura: 12 }), new Date(2027, 0, 20));
  assert.deepEqual(primeiroDas({ hoje, novo: true }), new Date(2027, 0, 20));
  // Abriu em março: já pagou os anteriores, o próximo é o de sempre
  assert.deepEqual(primeiroDas({ hoje, mesAbertura: 3 }), new Date(2026, 11, 20));
  // O .ics segue esse início
  assert.match(gerarIcs({ hoje, inicioDas: new Date(2027, 0, 20) }), /DTSTART;VALUE=DATE:20270120/);
});

test('quem ainda vai abrir: a boleira que espera R$ 3.000 por mês', () => {
  // 3.000 × 12 = 36.000 no ano, abaixo de 81.000 (44%): folga; cabe 6.750 − 3.000 = 3.750 a mais por mês
  const t = simularNovo({ mensal: 3000 });
  assert.equal(t.total, 36000);
  assert.equal(t.restante, 45000);
  assert.equal(t.folgaMensal, 3750);
  assert.equal(t.faixa, 'folga');
  // 7.000 por mês = 84.000 no ano: passa 3.000 (3,7%), dentro dos 20%
  const p = simularNovo({ mensal: 7000 });
  assert.equal(p.folgaMensal, -250);
  assert.equal(p.situacao, 'ate-20');
  // Como ME (comércio, anexo I 4%): 3.000 × 4% = 120,00 + INSS do pró-labore mínimo 178,31
  // + contador 300 = 598,31 por mês; MEI 82,05
  const r = meiOuMe({ atividade: 'comercio', mensal: 3000, contador: 300 });
  assert.equal(r.me, 598.31);
  assert.equal(r.diferenca, 516.26);
});

test('MEI ou ME conta o trabalho em vista', () => {
  // Abriu em março (10 meses de MEI): 52.000 + 15.000 = 67.000 ÷ 10 = 6.700 por mês; RBT12 80.400
  // Anexo III 6%: 402,00; pró-labore 28% = 1.876,00, INSS 11% = 206,36 → 608,36 + contador 300 = 908,36
  const r = meiOuMe({ atividade: 'servicos', faturado: 52000, mesAbertura: 3, mesAte: 10, extra: 15000, contador: 300 });
  assert.equal(r.mediaMensal, 6700);
  assert.equal(r.mesesBase, 10); // março a dezembro, com o trabalho em vista
  assert.equal(r.simples, 402);
  assert.equal(r.inssProLabore, 206.36);
  assert.equal(r.me, 908.36);
});

test('dobrar linha não parte acento no meio', () => {
  const longa = `DESCRIPTION:${'ção '.repeat(40)}`;
  const dobrada = dobrarLinha(longa);
  for (const l of dobrada.split('\r\n')) assert.ok(Buffer.byteLength(l, 'utf8') <= 75);
  assert.equal(dobrada.replace(/\r\n /g, ''), longa);
});

test('link do Google Agenda', () => {
  const u = new URL(linkGoogleAgenda('das', { hoje: new Date(2026, 11, 8) }));
  assert.equal(u.hostname, 'calendar.google.com');
  // 20/12/2026 é domingo: o evento fica na segunda, 21/12, como no .ics e no texto da página
  assert.equal(u.searchParams.get('dates'), '20261221/20261222');
  assert.equal(u.searchParams.get('recur'), `RRULE:${RRULE_DAS}`);
  // Num mês em que o 20 é dia de semana, fica no 20
  assert.equal(new URL(linkGoogleAgenda('das', { hoje: new Date(2027, 0, 5) })).searchParams.get('dates'), '20270120/20270121');
});

test('passou mais de 20%: estimativa mínima do imposto retroativo', () => {
  // Designer: abriu em março (10 DAS de 86,05 = 860,50), total 52.000 + 30.000 = 82.000
  // 82.000 × 6% (anexo III, 1ª faixa) = 4.920,00 − 860,50 = 4.059,50
  assert.equal(impostoRetroativo(82000, 'servicos', 10), 4059.5);
  // Comércio, ano todo: 105.300 × 4% = 4.212,00 − 12 × 82,05 (984,60) = 3.227,40
  assert.equal(impostoRetroativo(105300, 'comercio', 12), 3227.4);
});

test('projeção: R$ 6.500 por mês, aberto antes de 2026', () => {
  // 6.500 × 12 = 78.000; 78.000 ÷ 81.000 = 96,3%: perto, mas cabe
  const p = projecaoMei({ mensal: 6500, mesHoje: 12 });
  assert.equal(p.projetado, 78000);
  assert.equal(p.limite, 81000);
  assert.equal(p.faixa, 'perto');
  assert.equal(p.falta, 3000);
  assert.equal(p.mesPassa, null);
});

test('projeção: faixas do limite (folga até 70%, perto até 100%) e quanto falta em reais', () => {
  // O Paulo: serviço, R$ 6.000 por mês: 72.000 no ano, 89% de 81.000: perto, faltam 9.000
  const paulo = projecaoMei({ mensal: 6000, mesHoje: 12 });
  assert.equal(paulo.faixa, 'perto');
  assert.equal(paulo.falta, 9000);
  // 4.725 × 12 = 56.700 = 70% exatos: ainda folga
  assert.equal(projecaoMei({ mensal: 4725, mesHoje: 12 }).faixa, 'folga');
  assert.equal(projecaoMei({ mensal: 4726, mesHoje: 12 }).faixa, 'perto');
  // Passou: falta negativa (7.000 × 12 = 84.000, 3.000 acima)
  assert.equal(projecaoMei({ mensal: 7000, mesHoje: 12 }).falta, -3000);
});

test('projeção: R$ 7.000 por mês passa do limite em dezembro', () => {
  // 11 × 7.000 = 77.000 (cabe); 12 × 7.000 = 84.000 (passa, 3,7% acima: dentro dos 20%)
  const p = projecaoMei({ mensal: 7000, mesHoje: 3 });
  assert.equal(p.mesPassa, 12);
  assert.equal(p.faixa, 'ate-20');
});

test('projeção: o Jorge (abriu em fevereiro, R$ 58.000 até dezembro, sem dizer o mensal)', () => {
  // limite: 11 × 6.750 = 74.250; média 58.000 ÷ 11 = 5.272,73; o ano fecha em 58.000 (78%: perto)
  const p = projecaoMei({ mesAbertura: 2, faturado: 58000, mesHoje: 12 });
  assert.equal(p.limite, 74250);
  assert.equal(p.mensal, 5272.73);
  assert.equal(p.estimouMensal, true);
  assert.equal(p.projetado, 58000);
  assert.equal(p.falta, 16250);
  assert.equal(p.faixa, 'perto');
  assert.equal(p.mesPassa, null);
});

test('projeção: com o que já entrou, conta a partir do mês de hoje', () => {
  // 70.000 até setembro + 5.000 em out, nov e dez: passa em dezembro (70 + 15 = 85.000)
  const p = projecaoMei({ mensal: 5000, faturado: 70000, mesHoje: 9 });
  assert.equal(p.mesPassa, 12);
  assert.equal(p.projetado, 85000);
  assert.equal(p.faixa, 'ate-20');
  // Já passou
  assert.equal(projecaoMei({ mensal: 5000, faturado: 90000, mesHoje: 10 }).jaPassou, true);
});

test('projeção: quem ainda vai abrir compara 12 meses com o limite do ano', () => {
  // 7.000 × 12 = 84.000: passa no 12º mês; 10.000 × 12 = 120.000: 48% acima, passa no 9º mês
  assert.equal(projecaoMei({ mensal: 7000, novo: true, mesHoje: 12 }).mesPassa, 12);
  const p = projecaoMei({ mensal: 10000, novo: true, mesHoje: 12 });
  assert.equal(p.mesPassa, 9);
  assert.equal(p.faixa, 'acima-20');
  assert.equal(projecaoMei({ mensal: null, mesHoje: 12 }), null);
});
