/**
 * nao-encontrada.js: na página 404, um endereço que só erra na maiúscula, no acento ou na barra do
 * fim (/MEI, /Clt-x-PJ/, /salário-líquido) leva direto à página certa. O servidor diferencia
 * maiúscula de minúscula; este arquivo resolve para quem digitou ou recebeu o link assim.
 *
 * A lista vem do menu da própria 404 (calculadoras e Tabelas 2026).
 */

/** Sem acento, minúsculo, "13º" vira "13", pontuação vira espaço. */
function normalizar(texto) {
  return String(texto ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[º°ª]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const chave = (caminho) => normalizar(caminho).replace(/ /g, '-');
const caminhos = [...document.querySelectorAll('a.menu-item')].map((a) => a.getAttribute('href'));
const certo = caminhos.find((c) => chave(c) === chave(decodeURIComponent(location.pathname)));
if (certo && certo !== location.pathname) location.replace(certo + location.hash);
