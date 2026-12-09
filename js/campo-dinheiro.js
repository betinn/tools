/**
 * campo-dinheiro.js: máscara de real num <input>, feita para o teclado numérico do celular.
 *
 * HTML (o rótulo e o "R$" ficam no HTML, ver css/base.css, bloco .campo):
 *   <label for="salario">Salário bruto por mês</label>
 *   <div class="campo-caixa">
 *     <span class="campo-prefixo" aria-hidden="true">R$</span>
 *     <input id="salario" type="text" inputmode="decimal" autocomplete="off" enterkeyhint="done">
 *   </div>
 *
 * JS:
 *   import { ligarCampoDinheiro } from '/js/campo-dinheiro.js';
 *   const campo = ligarCampoDinheiro(document.querySelector('#salario'), {
 *     centavos: true,                  // aceita vírgula e até 2 casas (padrão true)
 *     aoMudar: (valor) => calcular(),  // valor: number ou null (campo vazio)
 *   });
 *   campo.valor;          // number ou null
 *   campo.definir(5000);  // escreve "5.000" no campo (sem disparar aoMudar; ver "Digitou antes" abaixo)
 *
 * Como se comporta:
 *   - Põe os pontos de milhar enquanto a pessoa digita: "5000" vira "5.000".
 *   - O cursor fica onde estava, contando dígitos, então apagar ou digitar no meio não faz ele pular.
 *   - Um ponto digitado vira vírgula (alguns teclados de celular só têm ponto).
 *   - Colar "R$ 5.000,00", "5000.5" ou "5,000.50" funciona (usa lerReal de dinheiro.js).
 *   - Não força ",00": a pessoa vê o que digitou.
 *   - Digitou antes de o JS chegar (internet lenta, ou dedo rápido logo que a página aparece)? O que a
 *     pessoa digitou vale mais: os definir() da montagem da página (ler o link, pôr os padrões), feitos
 *     logo depois de ligar o campo, não apagam o texto, e, assim que a montagem termina, o campo chama
 *     aoMudar com o valor, como se ela tivesse acabado de digitar. Antes, "4500" virava "500".
 *     A página não precisa fazer nada: basta ligar o campo e montar o estado no mesmo passo síncrono
 *     do módulo, como as ferramentas já fazem.
 */

import { lerReal, formatarReal } from './dinheiro.js';

/** Formata o texto cru mantendo só dígitos e a primeira vírgula, com pontos de milhar. */
export function mascararTexto(texto, { centavos = true } = {}) {
  let t = String(texto).replace(/[^\d,]/g, '');
  let inteiro = t;
  let decimal = null;
  const virgula = t.indexOf(',');
  if (virgula !== -1) {
    inteiro = t.slice(0, virgula);
    decimal = centavos ? t.slice(virgula + 1).replace(/,/g, '').slice(0, 2) : null;
  }
  inteiro = inteiro.replace(/^0+(?=\d)/, '');
  if (inteiro === '' && decimal !== null) inteiro = '0';
  const comPontos = inteiro.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return decimal !== null ? `${comPontos},${decimal}` : comPontos;
}

/** Quantos caracteres "que contam" (dígitos e vírgula) há antes da posição. */
function contarSignificativos(texto, posicao) {
  let n = 0;
  for (let i = 0; i < posicao && i < texto.length; i++) if (/[\d,]/.test(texto[i])) n++;
  return n;
}

/** Posição no texto formatado logo depois do n-ésimo caractere que conta. */
function posicaoDoSignificativo(texto, n) {
  if (n <= 0) return 0;
  let vistos = 0;
  for (let i = 0; i < texto.length; i++) {
    if (/[\d,]/.test(texto[i])) vistos++;
    if (vistos === n) return i + 1;
  }
  return texto.length;
}

/**
 * Arruma o texto que a pessoa digitou antes de a máscara existir (sem o JS, o ponto não virou vírgula
 * nem ganhou os pontos de milhar). Com ponto, lê como lerReal ("3.200" é três mil e duzentos, "10.50" é
 * dez e cinquenta); sem ponto, só põe a máscara, e assim "10," continua esperando os centavos.
 * Puro: usado nos testes.
 *   normalizarDigitado('4500')   // '4.500'
 *   normalizarDigitado('10.50')  // '10,50'
 *   normalizarDigitado('abc')    // ''
 */
export function normalizarDigitado(texto, { centavos = true } = {}) {
  const t = String(texto ?? '');
  if (!t.includes('.')) return mascararTexto(t, { centavos });
  const valor = lerReal(t);
  if (valor == null) return '';
  const numero = centavos ? Math.abs(valor) : Math.trunc(Math.abs(valor));
  return formatarReal(numero, { centavos, simbolo: false }).replace(/,00$/, '');
}

export function ligarCampoDinheiro(input, { centavos = true, aoMudar = () => {} } = {}) {
  if (!input.hasAttribute('inputmode')) input.setAttribute('inputmode', 'decimal');
  input.setAttribute('autocomplete', input.getAttribute('autocomplete') || 'off');
  input.spellcheck = false;

  // A pessoa já digitou antes de o JS chegar? (O valor difere do que veio no HTML e tem número.)
  // Enquanto a página se monta, no mesmo passo síncrono em que ligou o campo, definir() não apaga esse
  // texto; numa microtarefa, logo depois da montagem e antes de qualquer outro toque ou tecla, o campo
  // passa o valor para a página pelo aoMudar.
  let digitadoAntes = input.value !== input.defaultValue && lerReal(input.value) != null;
  if (digitadoAntes) {
    input.value = normalizarDigitado(input.value, { centavos });
    if (document.activeElement === input) input.setSelectionRange(input.value.length, input.value.length);
  }

  let ultimo = input.value;

  if (digitadoAntes) {
    queueMicrotask(() => {
      if (!digitadoAntes) return;
      digitadoAntes = false;
      ultimo = input.value;
      aoMudar(lerReal(input.value));
    });
  }

  function aplicar(novoTexto, cursorSignificativo) {
    const formatado = mascararTexto(novoTexto, { centavos });
    input.value = formatado;
    if (document.activeElement === input && cursorSignificativo != null) {
      const pos = posicaoDoSignificativo(formatado, cursorSignificativo);
      input.setSelectionRange(pos, pos);
    }
    if (formatado !== ultimo) {
      ultimo = formatado;
      aoMudar(lerReal(formatado));
    }
  }

  input.addEventListener('input', (e) => {
    let texto = input.value;
    let cursor = input.selectionStart ?? texto.length;
    // Ponto digitado vira vírgula (teclado de celular sem vírgula).
    if (e.data === '.' && centavos && !texto.slice(0, cursor - 1).includes(',') && !texto.slice(cursor).includes(',')) {
      texto = texto.slice(0, cursor - 1) + ',' + texto.slice(cursor);
    }
    // Uma segunda vírgula digitada é ignorada.
    const virgulas = (texto.match(/,/g) || []).length;
    if (virgulas > 1 && e.data && /[,.]/.test(e.data)) {
      texto = texto.slice(0, cursor - 1) + texto.slice(cursor);
      cursor -= 1;
    }
    // "3.200" digitado: a vírgula (vinda do ponto) seguida de 3 dígitos era milhar, não centavos.
    if (centavos) ({ texto, cursor } = virgulaDeMilhar(texto, cursor));
    aplicar(texto, contarSignificativos(texto, cursor));
  });

  input.addEventListener('paste', (e) => {
    const colado = e.clipboardData?.getData('text');
    if (colado == null) return;
    const valor = lerReal(colado);
    if (valor == null) return;
    e.preventDefault();
    const texto = formatarReal(Math.abs(valor), { centavos, simbolo: false }).replace(/,00$/, '');
    aplicar(texto, null);
    input.setSelectionRange(input.value.length, input.value.length);
  });

  // Ao sair do campo, completa a casa decimal pela metade: "10,5" vira "10,50".
  input.addEventListener('blur', () => {
    if (/,\d$/.test(input.value)) {
      input.value += '0';
      ultimo = input.value;
    } else if (/,$/.test(input.value)) {
      input.value = input.value.slice(0, -1);
      ultimo = input.value;
    }
  });

  return {
    get valor() {
      return lerReal(input.value);
    },
    definir(valor) {
      if (digitadoAntes) return; // montagem da página: não apaga o que a pessoa digitou antes do JS
      if (valor == null || !Number.isFinite(valor)) {
        input.value = '';
      } else {
        input.value = formatarReal(valor, { centavos, simbolo: false }).replace(/,00$/, '');
      }
      ultimo = input.value;
    },
  };
}

/**
 * Corrige "3.200" digitado com ponto (que vira vírgula ao digitar): se a única vírgula tem exatamente
 * 3 dígitos depois, ela era separador de milhar, porque centavo tem 2 casas. Tira a vírgula e
 * ajusta o cursor. Puro: usado nos testes. Acrescentado pela ferramenta /clt-x-pj.
 *   virgulaDeMilhar('3,200', 5)  // { texto: '3200', cursor: 4 }
 *   virgulaDeMilhar('3,20', 4)   // { texto: '3,20', cursor: 4 }   (centavos: não mexe)
 */
export function virgulaDeMilhar(texto, cursor) {
  const t = String(texto);
  const m = t.match(/^([^,]*),(\d{3})$/);
  if (!m || !/\d/.test(m[1])) return { texto: t, cursor };
  const posicao = m[1].length;
  return { texto: m[1] + m[2], cursor: cursor > posicao ? cursor - 1 : cursor };
}
