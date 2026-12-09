/**
 * compartilhar.js: botão de compartilhar a conta. Vai para a conversa uma frase curta com o resultado e,
 * na linha de baixo, o link (que leva os números no #).
 *
 * HTML:
 *   <button type="button" class="botao" id="compartilhar">Compartilhar resultado</button>
 *
 * JS:
 *   import { ligarCompartilhar, avisar, copiarTexto, montarMensagem } from '/js/compartilhar.js';
 *   ligarCompartilhar(document.querySelector('#compartilhar'), {
 *     titulo: 'Vale mais CLT ou PJ?',
 *     texto: () => `No PJ sobram R$ 1.200 a mais por mês. Veja a conta:`,  // frase do resultado: texto ou função
 *     // url: () => location.href  (padrão: o endereço atual, com o # do estado)
 *   });
 *   avisar('Pronto');  // o mesmo aviso curto, em cima do botão em foco (ou { perto: elemento })
 *   await copiarTexto('texto')  // true se copiou; sem rolar a página (para botões "Copiar texto")
 *   montarMensagem('No PJ sobram R$ 1.200. Veja a conta:', 'https://…')
 *     // "No PJ sobram R$ 1.200. Veja a conta:\nhttps://…" (o que vai para a conversa; puro, testado)
 *
 * texto (opcional): uma frase curta com o resultado, que vai junto do link. Escreva para quem recebe
 * ("O PJ rende R$ 7.738 a mais por ano nesta conta. Veja:"), sem o link (ele entra sozinho na linha de
 * baixo). Use uma função para a frase acompanhar a conta da hora. Sem texto (ou texto vazio), vai só o
 * link. As chamadas antigas continuam valendo: quem já passava texto agora tem a frase também na cópia.
 *
 * Como funciona:
 *   1. Com Web Share API (quase todo celular): abre a folha de compartilhar do sistema (WhatsApp,
 *      Telegram…) com a frase e o link no mesmo texto. O link vai dentro do texto, e não no campo url,
 *      porque alguns apps (o WhatsApp no iPhone, por exemplo) descartam o texto quando recebem os dois
 *      separados. Se a pessoa cancelar, nada acontece.
 *   2. Sem ela (a maioria dos computadores): copia a mesma mensagem e mostra "Texto e link copiados" por
 *      2,5 s, em cima do próprio botão (nunca sobre o resultado), num aviso que leitor de tela também
 *      anuncia (role="status").
 *   3. Se nem copiar der (navegador antigo, permissão negada): mostra a mensagem num aviso que dá para
 *      selecionar e copiar à mão.
 * Nada aqui rola a página: o aviso é fixo (fora do fluxo) e a cópia de reserva usa um campo fixo e
 * invisível, focado sem rolar, e devolve o foco ao botão também sem rolar.
 * Se a página pular ao focar o botão, o culpado costuma ser scroll-padding-bottom no html com o botão
 * numa barra presa (sticky): ver o bloco .barra-acao em css/base.css.
 */

let caixaAviso;
let temporizador;

function pegarAviso() {
  if (!caixaAviso) {
    caixaAviso = document.createElement('div');
    caixaAviso.className = 'aviso';
    caixaAviso.setAttribute('role', 'status');
    caixaAviso.setAttribute('aria-live', 'polite');
    document.body.append(caixaAviso);
  }
  return caixaAviso;
}

/**
 * Onde o aviso aparece: em cima do botão que a pessoa tocou, para não cobrir o resultado.
 *   - botão numa barra presa (.barra-acao, sticky) que está à vista: o aviso cobre a barra inteira;
 *   - outro botão ou link: o aviso abre na linha do botão, por cima dele, dentro da tela;
 *   - sem botão (ou ele fora da tela): o lugar padrão do css, embaixo e à esquerda.
 * Só mexe em propriedades pelo CSSOM (element.style.*), o que a CSP permite.
 */
const PROPRIEDADES = ['top', 'bottom', 'left', 'width', 'min-height', 'max-width'];

function posicionar(aviso, perto) {
  for (const p of PROPRIEDADES) aviso.style.removeProperty(p);
  aviso.removeAttribute('data-lugar');
  if (!(perto instanceof HTMLElement) || !perto.isConnected) return;
  const r = perto.getBoundingClientRect();
  const alturaTela = window.innerHeight;
  const larguraTela = document.documentElement.clientWidth;
  if (!r.width || !r.height || r.bottom <= 0 || r.top >= alturaTela) return;

  const barra = perto.closest('.barra-acao');
  if (barra && getComputedStyle(barra).position === 'sticky') {
    const b = barra.getBoundingClientRect();
    if (b.top >= 0 && b.bottom <= alturaTela + 1) {
      // Na largura dos botões da barra (a barra em si pode ir de ponta a ponta da tela).
      const filhos = [...barra.children].map((f) => f.getBoundingClientRect()).filter((f) => f.width);
      const esquerda = Math.min(...filhos.map((f) => f.left), r.left);
      const direita = Math.max(...filhos.map((f) => f.right), r.right);
      aviso.dataset.lugar = 'barra';
      aviso.style.left = `${esquerda}px`;
      aviso.style.width = `${direita - esquerda}px`;
      aviso.style.maxWidth = 'none';
      aviso.style.bottom = `${Math.max(0, alturaTela - b.bottom)}px`;
      aviso.style.minHeight = `${b.height}px`;
      return;
    }
  }

  aviso.dataset.lugar = 'botao';
  const margem = 8;
  const largura = aviso.offsetWidth;
  const altura = aviso.offsetHeight;
  const esquerda = Math.max(margem, Math.min(r.left, larguraTela - largura - margem));
  const topo = Math.max(margem, Math.min(r.top, alturaTela - altura - margem));
  aviso.style.left = `${esquerda}px`;
  aviso.style.top = `${topo}px`;
  aviso.style.bottom = 'auto';
}

/** O botão ou link em foco (quem acabou de ser tocado), para o aviso aparecer em cima dele. */
function emFoco() {
  const ativo = document.activeElement;
  return ativo instanceof HTMLElement && ativo.matches('button, a[href], [role="button"]') ? ativo : null;
}

/**
 * Mostra um aviso curto em cima do botão tocado (ver posicionar), ou embaixo da tela se não houver um.
 * perto: o elemento junto do qual o aviso aparece (padrão: o botão ou link em foco).
 * selecionavel: o aviso aceita toque e seleção (para copiar à mão o que não deu para copiar sozinho).
 */
export function avisar(mensagem, { duracao = 2500, selecionavel = false, perto = emFoco() } = {}) {
  const aviso = pegarAviso();
  aviso.textContent = mensagem;
  aviso.toggleAttribute('data-selecionavel', selecionavel);
  // Força o navegador a ver o estado "escondido" antes, para a transição rodar de novo.
  aviso.removeAttribute('data-visivel');
  posicionar(aviso, selecionavel ? null : perto);
  void aviso.offsetWidth;
  aviso.setAttribute('data-visivel', '');
  clearTimeout(temporizador);
  temporizador = setTimeout(() => aviso.removeAttribute('data-visivel'), duracao);
}

/** A frase e, na linha de baixo, o link. Sem frase, só o link. Puro: usado nos testes. */
export function montarMensagem(texto, url) {
  const frase = String(texto ?? '').trim();
  const link = String(url ?? '').trim();
  if (!frase) return link;
  if (!link) return frase;
  return `${frase}\n${link}`;
}

/**
 * Copia um texto para a área de transferência, sem rolar a página. Devolve true se deu certo.
 * Para os botões "Copiar texto" das ferramentas: await copiarTexto(texto) e, depois, avisar(…).
 */
export async function copiarTexto(texto) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(texto);
      return true;
    }
  } catch {
    /* cai no plano C */
  }
  // Plano C: um campo invisível e fixo no topo da tela (não entra no fluxo), focado sem rolar.
  const antes = document.activeElement;
  const area = document.createElement('textarea');
  try {
    area.value = texto;
    area.setAttribute('readonly', '');
    area.tabIndex = -1;
    area.className = 'copia-invisivel';
    document.body.append(area);
    area.focus({ preventScroll: true });
    area.select();
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    area.remove();
    if (antes instanceof HTMLElement) antes.focus({ preventScroll: true });
  }
}

const valor = (x) => (typeof x === 'function' ? x() : x);

export function ligarCompartilhar(botao, { titulo = document.title, texto = '', url = () => location.href } = {}) {
  botao.addEventListener('click', async () => {
    const link = valor(url);
    const frase = valor(texto);
    const mensagem = montarMensagem(frase, link);
    const dados = mensagem === link ? { title: valor(titulo), url: link } : { title: valor(titulo), text: mensagem };
    if (navigator.share && (!navigator.canShare || navigator.canShare(dados))) {
      try {
        await navigator.share(dados);
        return;
      } catch (erro) {
        if (erro?.name === 'AbortError') return; // a pessoa fechou a folha de compartilhar
      }
    }
    if (await copiarTexto(mensagem)) {
      avisar(mensagem === link ? 'Link copiado. É só colar na conversa.' : 'Texto e link copiados. É só colar na conversa.', {
        perto: botao,
      });
    } else {
      avisar(`Copie e cole na conversa: ${mensagem}`, { duracao: 10000, selecionavel: true });
    }
  });
}
