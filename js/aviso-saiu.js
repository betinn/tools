/**
 * aviso-saiu.js: na inicial, um aviso curto para quem chega por um link de uma ferramenta que saiu
 * do site. O servidor manda o endereço antigo para a inicial com o motivo no fragmento:
 *   /preco-de-freela/  →  301 para  /#saiu=preco-de-freela
 * Com esse fragmento, aparece acima do menu o aviso de SAIU (abaixo), com um botão para fechar.
 * Ao fechar, o # sai do endereço (sem rolar e sem criar entrada no histórico).
 *
 * HTML (index.html): <div class="aviso-saiu" hidden><p class="aviso-saiu-texto" role="status"></p>
 *   <button type="button" class="aviso-saiu-fechar" aria-label="Fechar o aviso">…</button></div>
 *
 * Ferramenta nova que sair do site: acrescente uma linha em SAIU e peça o redirecionamento.
 */

export const SAIU = {
  'preco-de-freela': 'A calculadora de preço de freela saiu do site. Veja as outras calculadoras abaixo.',
};

/** O texto do aviso para um fragmento ("#saiu=preco-de-freela"), ou null. Puro: usado nos testes. */
export function avisoDoFragmento(fragmento) {
  const nome = new URLSearchParams(String(fragmento || '').replace(/^#/, '')).get('saiu');
  return nome && Object.hasOwn(SAIU, nome) ? SAIU[nome] : null;
}

const caixa = typeof document !== 'undefined' ? document.querySelector('.aviso-saiu') : null;
const texto = caixa && avisoDoFragmento(location.hash);
if (caixa && texto) {
  caixa.hidden = false;
  caixa.querySelector('.aviso-saiu-texto').textContent = texto;
  caixa.querySelector('.aviso-saiu-fechar').addEventListener('click', () => {
    caixa.hidden = true;
    history.replaceState(history.state, '', location.pathname + location.search);
    document.querySelector('.menu-item')?.focus({ preventScroll: true });
  });
}
