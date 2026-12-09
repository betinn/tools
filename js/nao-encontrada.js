/**
 * nao-encontrada.js: na página 404, um endereço que só erra na maiúscula, no acento ou na barra do
 * fim (/MEI, /Clt-x-PJ/, /preço-de-freela) leva direto à página certa. O servidor diferencia
 * maiúscula de minúscula; este arquivo resolve para quem digitou ou recebeu o link assim.
 *
 * A lista vem dos cartões da própria 404 (os que não estão com hidden), mais a inicial.
 */
import { normalizar } from './busca.js';

const chave = (caminho) => normalizar(caminho).replace(/ /g, '-');
const caminhos = [...document.querySelectorAll('.lista > li:not([hidden]) a.cartao')].map((a) => a.getAttribute('href'));
const certo = caminhos.find((c) => chave(c) === chave(decodeURIComponent(location.pathname)));
if (certo && certo !== location.pathname) location.replace(certo + location.hash);
