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
 *
 * Âncoras da página (#resultado, #conteudo, #liquido: "Pular para…", "ver a conta") também usam o #.
 * Só um fragmento com "=" é estado; as âncoras nunca tiram os números do endereço nem zeram a conta.
 * Ao ser importado, este módulo cuida disso sozinho, sem nada na ferramenta:
 *   - Clique (toque, Enter) num <a href="#alvo"> sem "=": rola até o alvo sem trocar o endereço
 *     (suave, ou na hora com prefers-reduced-motion), abre um <details> fechado em volta dele e põe o
 *     foco no alvo (com tabindex="-1" se ele não for focável, tirado quando o foco sai), para o
 *     "Pular para…" continuar útil a quem usa teclado ou leitor de tela. Não cria entrada no
 *     histórico: o botão voltar continua saindo da página com um toque.
 *     Link com "=" (#clt=5000), com target, download ou tecla de modificador segue o normal, e
 *     o clique que a ferramenta já tratou (preventDefault) também.
 *   - Se o # trocar mesmo assim para algo sem "=" (alguém digitou #resultado no endereço, um
 *     location.hash = 'x'), o endereço volta a levar o último estado escrito, sem rolar, e o
 *     aoMudarEstado não é chamado.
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

/**
 * O fragmento leva estado? Só com "=": "#clt=5000" sim; "#resultado", "#" e "" não (são âncoras ou
 * nada). Puro: usado nos testes.
 */
export function fragmentoTemEstado(fragmento) {
  return String(fragmento ?? '').replace(/^#/, '').includes('=');
}

/** Id do alvo de um href de âncora sem estado ("#resultado" → "resultado"; "#" → ""), ou null. Puro. */
export function idDaAncora(href) {
  const h = String(href ?? '');
  if (!h.startsWith('#') || fragmentoTemEstado(h)) return null;
  try {
    return decodeURIComponent(h.slice(1));
  } catch {
    return h.slice(1);
  }
}

// O último fragmento de estado (sem o #) que esteve no endereço: volta para lá depois de uma âncora.
let ultimoFragmento = typeof location !== 'undefined' && fragmentoTemEstado(location.hash) ? location.hash.slice(1) : '';
const ouvintes = [];

export function lerEstado(tipos) {
  return lerFragmento(fragmentoTemEstado(location.hash) ? location.hash : '', tipos);
}

export function escreverEstado(estado) {
  const fragmento = montarFragmento(estado);
  ultimoFragmento = fragmento;
  const url = location.pathname + location.search + (fragmento ? `#${fragmento}` : '');
  if (url !== location.pathname + location.search + location.hash) {
    history.replaceState(history.state, '', url);
  }
}

export function aoMudarEstado(funcao, tipos) {
  ouvintes.push(() => funcao(lerEstado(tipos)));
}

/** O # mudou: com estado, avisa a ferramenta; sem estado (âncora), devolve os números ao endereço. */
function aoMudarHash() {
  if (fragmentoTemEstado(location.hash)) {
    ultimoFragmento = location.hash.slice(1);
    for (const ouvinte of ouvintes) ouvinte();
    return;
  }
  const url = location.pathname + location.search + (ultimoFragmento ? `#${ultimoFragmento}` : '');
  history.replaceState(history.state, '', url); // não rola: a rolagem até a âncora já aconteceu
}

const FOCAVEL = 'a[href], button, input, select, textarea, summary, [tabindex], [contenteditable="true"]';

/** Clique num link de âncora sem "=": rola e põe o foco no alvo, sem trocar o endereço. */
function aoClicar(evento) {
  if (evento.defaultPrevented || evento.button !== 0) return;
  if (evento.metaKey || evento.ctrlKey || evento.shiftKey || evento.altKey) return;
  const link = evento.target?.closest?.('a[href^="#"]');
  if (!link || link.hasAttribute('target') || link.hasAttribute('download')) return;
  const id = idDaAncora(link.getAttribute('href'));
  if (id == null) return; // link com estado: navegação normal, o hashchange aplica os números
  const alvo = id ? document.getElementById(id) : null;
  const topo = !alvo && (id === '' || id.toLowerCase() === 'top'); // "#" e "#top" levam ao topo
  if (!alvo && !topo) return; // alvo que não existe: deixa o navegador (e a rede de segurança) cuidar
  evento.preventDefault();
  const comportamento = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  if (!alvo) {
    window.scrollTo({ top: 0, behavior: comportamento });
    return;
  }
  // Como a navegação de âncora do navegador: um <details> fechado em volta do alvo abre.
  for (let d = alvo.parentElement?.closest('details:not([open])'); d; d = d.parentElement?.closest('details:not([open])')) {
    d.open = true;
  }
  alvo.scrollIntoView({ behavior: comportamento, block: 'start' });
  if (!alvo.matches(FOCAVEL)) {
    alvo.setAttribute('tabindex', '-1');
    alvo.setAttribute('data-foco-ancora', '');
    alvo.addEventListener(
      'blur',
      () => {
        alvo.removeAttribute('tabindex');
        alvo.removeAttribute('data-foco-ancora');
      },
      { once: true },
    );
  }
  alvo.focus({ preventScroll: true });
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  window.addEventListener('hashchange', aoMudarHash);
  document.addEventListener('click', aoClicar);
}
