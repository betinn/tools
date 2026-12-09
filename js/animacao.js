/**
 * animacao.js: movimento curto e satisfatório, que some quando a pessoa pede menos movimento.
 *
 *   import { semMovimento, animar, encaixar, crescer, contar, DURACAO, CURVA } from '/js/animacao.js';
 *
 *   semMovimento()                 // true se o sistema pede prefers-reduced-motion: reduce
 *   animar(el, [{opacity: 0}, {opacity: 1}], { duracao: DURACAO.media })  // Web Animations
 *   encaixar(el)                   // bloco que aparece e se encaixa com leve mola
 *   crescer(barra, 0.62)           // barra cresce até 62% (transform: scaleX) e assenta com mola
 *   contar({ de: 0, para: 5000, aoPasso: (v) => (el.textContent = formatarReal(v)) })
 *                                  // número que rola até o valor novo (ver resultado.js)
 *
 * Tudo devolve uma Promise que resolve no fim (ou na hora, sem movimento).
 * Só anima transform e opacity, para não pesar no celular. As curvas e durações são as mesmas
 * de css/base.css (--curva-encaixe, --dur-media…): se mudar lá, mude aqui.
 *
 * Barras: para `crescer`, deixe no CSS `transform-origin: left` na barra (largura cheia = 100%).
 */

export const DURACAO = { rapida: 150, media: 280, lenta: 450 };
export const CURVA = {
  saida: 'cubic-bezier(0.16, 1, 0.3, 1)',
  encaixe: 'cubic-bezier(0.34, 1.4, 0.64, 1)',
  padrao: 'cubic-bezier(0.4, 0, 0.2, 1)',
};

const consulta = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;

export function semMovimento() {
  return Boolean(consulta?.matches);
}

/** el.animate com os padrões da casa. Sem movimento, aplica o último quadro e resolve na hora. */
export function animar(el, quadros, { duracao = DURACAO.media, curva = CURVA.saida, atraso = 0 } = {}) {
  if (!el || typeof el.animate !== 'function' || semMovimento()) {
    return Promise.resolve();
  }
  const a = el.animate(quadros, { duration: duracao, easing: curva, delay: atraso, fill: 'backwards' });
  return a.finished.catch(() => {});
}

/** Aparece subindo um pouco e se encaixa (passa da escala 1 e volta). */
export function encaixar(el, { atraso = 0 } = {}) {
  return animar(
    el,
    [
      { opacity: 0, transform: 'translateY(8px) scale(0.98)' },
      { opacity: 1, transform: 'none' },
    ],
    { duracao: DURACAO.lenta, curva: CURVA.encaixe, atraso },
  );
}

/** Pulso curto de "mudou": usado quando um número muda sem trocar de lugar. */
export function pulsar(el) {
  return animar(el, [{ transform: 'scale(1.035)' }, { transform: 'none' }], {
    duracao: DURACAO.media,
    curva: CURVA.encaixe,
  });
}

const escalaAtual = new WeakMap();

/** Barra que cresce (ou encolhe) até a fração dada, de 0 a 1, com leve mola. */
export function crescer(el, fracao) {
  const alvo = Math.max(0, Math.min(1, fracao));
  const de = escalaAtual.get(el) ?? 0;
  escalaAtual.set(el, alvo);
  el.style.transform = `scaleX(${alvo})`; // estilo via CSSOM: a CSP permite (só proíbe style="" no HTML)
  return animar(el, [{ transform: `scaleX(${de})` }, { transform: `scaleX(${alvo})` }], {
    duracao: DURACAO.lenta,
    curva: CURVA.encaixe,
  });
}

/**
 * Conta de `de` até `para` em `duracao` ms, chamando aoPasso(valor) a cada quadro.
 * Começa rápido e desacelera (curva de saída). Sem movimento, chama aoPasso(para) uma vez.
 * Devolve { parar(), fim: Promise }.
 */
export function contar({ de, para, aoPasso, duracao = DURACAO.lenta }) {
  if (semMovimento() || !Number.isFinite(de) || de === para || typeof requestAnimationFrame !== 'function') {
    aoPasso(para);
    return { parar() {}, fim: Promise.resolve() };
  }
  let parado = false;
  let quadro;
  const inicio = performance.now();
  const fim = new Promise((resolver) => {
    const passo = (agora) => {
      if (parado) return resolver();
      const t = Math.min(1, (agora - inicio) / duracao);
      const suave = 1 - (1 - t) ** 3;
      aoPasso(t === 1 ? para : de + (para - de) * suave);
      if (t < 1) quadro = requestAnimationFrame(passo);
      else resolver();
    };
    quadro = requestAnimationFrame(passo);
  });
  return {
    parar() {
      parado = true;
      cancelAnimationFrame(quadro);
    },
    fim,
  };
}
