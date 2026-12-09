/**
 * resultado.js: o bloco de resposta de uma ferramenta. Número grande que rola até o valor novo,
 * uma frase curta e a conta explicada passo a passo, que a pessoa abre se quiser.
 *
 * HTML (estilos em css/base.css, bloco .resultado):
 *   <section class="resultado" id="resultado" aria-labelledby="resultado-rotulo">
 *     <p class="resultado-rotulo" id="resultado-rotulo">Sobra por mês no PJ</p>
 *     <output class="resultado-numero" aria-live="off">R$ 0</output>
 *     <p class="resultado-frase"></p>
 *     <details class="resultado-passos">
 *       <summary>Como chegamos nesse número</summary>
 *       <ol></ol>
 *     </details>
 *   </section>
 *
 * JS:
 *   import { criarResultado } from '/js/resultado.js';
 *   import { formatarReal } from '/js/dinheiro.js';
 *   const resultado = criarResultado(document.querySelector('#resultado'), {
 *     formatar: (v) => formatarReal(v, { centavos: false }),   // padrão: real sem centavos
 *   });
 *   resultado.mostrar({
 *     valor: 4123.45,
 *     frase: 'No PJ você fica com R$ 812 a mais por mês.',
 *     passos: [
 *       { texto: 'Faturamento do mês', valor: 'R$ 10.000' },
 *       { texto: 'Menos o imposto do Simples (6%)', valor: '− R$ 600' },
 *     ],
 *   });
 *   resultado.limpar('Preencha o salário para ver a conta.');
 *
 * Detalhes:
 *   - O número rola do valor anterior até o novo em 450 ms (sem movimento: troca direto).
 *   - Leitor de tela: o número não é anunciado a cada quadro; uma região escondida anuncia
 *     o valor final e a frase, 600 ms depois da última mudança (para não falar a cada tecla).
 *   - Os passos são texto: escreva em linguagem simples, um passo por linha, com o valor ao lado.
 */

import { formatarReal } from './dinheiro.js';
import { contar, pulsar } from './animacao.js';

export function criarResultado(raiz, { formatar = (v) => formatarReal(v, { centavos: false }) } = {}) {
  const numero = raiz.querySelector('.resultado-numero');
  const frase = raiz.querySelector('.resultado-frase');
  const lista = raiz.querySelector('.resultado-passos ol');
  numero?.setAttribute('aria-live', 'off');

  const anuncio = document.createElement('p');
  anuncio.className = 'so-leitor';
  anuncio.setAttribute('aria-live', 'polite');
  raiz.append(anuncio);

  let atual = null;
  let contagem = null;
  let temporizador;

  function anunciar(texto) {
    clearTimeout(temporizador);
    temporizador = setTimeout(() => {
      anuncio.textContent = texto;
    }, 600);
  }

  function desenharPassos(passos = []) {
    if (!lista) return;
    lista.replaceChildren(
      ...passos.map(({ texto, valor }) => {
        const li = document.createElement('li');
        const t = document.createElement('span');
        t.textContent = texto;
        li.append(t);
        if (valor != null) {
          const v = document.createElement('span');
          v.className = 'passo-valor';
          v.textContent = valor;
          li.append(v);
        }
        return li;
      }),
    );
    const detalhes = raiz.querySelector('.resultado-passos');
    if (detalhes) detalhes.hidden = passos.length === 0;
  }

  return {
    mostrar({ valor, frase: textoFrase = '', passos = [] }) {
      contagem?.parar();
      const de = atual;
      atual = valor;
      if (numero) {
        contagem = contar({
          de: de ?? 0, // na primeira vez, rola a partir de zero
          para: valor,
          aoPasso: (v) => {
            numero.textContent = formatar(v);
          },
        });
        if (de != null && formatar(de) !== formatar(valor)) pulsar(numero);
      }
      if (frase) frase.textContent = textoFrase;
      desenharPassos(passos);
      raiz.removeAttribute('data-vazio');
      anunciar(`${raiz.querySelector('.resultado-rotulo')?.textContent ?? ''}: ${formatar(valor)}. ${textoFrase}`);
    },
    limpar(mensagem = '') {
      contagem?.parar();
      atual = null;
      if (numero) numero.textContent = '–';
      if (frase) frase.textContent = mensagem;
      desenharPassos([]);
      raiz.setAttribute('data-vazio', '');
    },
    get valor() {
      return atual;
    },
  };
}
