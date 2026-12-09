/**
 * busca.js: a busca da página central (js/inicio.js). Funções puras, testadas em tests/inicio.test.mjs.
 *
 *   normalizar('Rescisão e 13º')  // 'rescisao e 13'
 *   filtrar('13 salario', cartoes, (c) => textoNormalizado(c))  // cartões com as duas palavras
 */

/** Sem acento, minúsculo, "13º" vira "13", pontuação vira espaço. */
export function normalizar(texto) {
  return String(texto ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[º°ª]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Itens que batem com a consulta: toda palavra digitada aparece no texto (já normalizado) do item. */
export function filtrar(consulta, itens, texto) {
  const palavras = normalizar(consulta).split(' ').filter(Boolean);
  if (!palavras.length) return itens;
  return itens.filter((item) => palavras.every((p) => texto(item).includes(p)));
}
