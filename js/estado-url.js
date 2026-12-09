/**
 * estado-url.js: guarda o estado da ferramenta no fragmento da URL (a parte depois do #).
 *
 * O fragmento nunca vai para o servidor, então o link compartilhado leva as contas sem que nada
 * saia do aparelho. Nunca use a query string (?…) para isso.
 *
 *   import { lerEstado, escreverEstado, aoMudarEstado } from '/js/estado-url.js';
 *
 *   // tools.rascunhos.app/clt-x-pj#salario=5000&dependentes=1&vr=sim
 *   lerEstado()  // { salario: '5000', dependentes: '1', vr: 'sim' }  (sempre texto)
 *   lerEstado({ salario: 'numero', dependentes: 'numero', vr: 'texto' })
 *                // { salario: 5000, dependentes: 1, vr: 'sim' }  (número inválido vira null)
 *
 *   escreverEstado({ salario: 5000, dependentes: 1, vr: 'sim', vazio: null })
 *     // troca a URL para #salario=5000&dependentes=1&vr=sim com history.replaceState:
 *     // não cria entrada no histórico (o botão voltar continua saindo da página) e não rola a tela.
 *     // Chaves com null, undefined ou '' ficam de fora. Sem nenhuma chave, o # some.
 *
 *   aoMudarEstado((estado) => …)  // quando a pessoa cola outro link com # na mesma aba
 *
 * Números vão com ponto decimal e sem milhar (5000.5), para o link ser curto e não ambíguo.
 */

/** Monta o texto do fragmento (sem o #) a partir de um objeto. Puro: usado nos testes. */
export function montarFragmento(estado) {
  const params = new URLSearchParams();
  for (const [chave, valor] of Object.entries(estado)) {
    if (valor == null || valor === '' || (typeof valor === 'number' && !Number.isFinite(valor))) continue;
    params.set(chave, typeof valor === 'number' ? String(Math.round(valor * 100) / 100) : String(valor));
  }
  return params.toString();
}

/** Lê um fragmento ("#a=1&b=2" ou "a=1&b=2"). Puro: usado nos testes. */
export function lerFragmento(fragmento, tipos) {
  const params = new URLSearchParams(String(fragmento || '').replace(/^#/, ''));
  const saida = {};
  if (!tipos) {
    for (const [chave, valor] of params) saida[chave] = valor;
    return saida;
  }
  for (const [chave, tipo] of Object.entries(tipos)) {
    const bruto = params.get(chave);
    if (bruto == null) {
      saida[chave] = null;
    } else if (tipo === 'numero') {
      const n = Number(bruto);
      saida[chave] = bruto.trim() !== '' && Number.isFinite(n) ? n : null;
    } else if (tipo === 'booleano') {
      saida[chave] = bruto === '1' || bruto === 'sim' || bruto === 'true';
    } else {
      saida[chave] = bruto;
    }
  }
  return saida;
}

export function lerEstado(tipos) {
  return lerFragmento(location.hash, tipos);
}

export function escreverEstado(estado) {
  const fragmento = montarFragmento(estado);
  const url = location.pathname + location.search + (fragmento ? `#${fragmento}` : '');
  if (url !== location.pathname + location.search + location.hash) {
    history.replaceState(history.state, '', url);
  }
}

export function aoMudarEstado(funcao, tipos) {
  window.addEventListener('hashchange', () => funcao(lerEstado(tipos)));
}
