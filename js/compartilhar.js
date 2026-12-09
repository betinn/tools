/**
 * compartilhar.js: botão de compartilhar o link da conta.
 *
 * HTML:
 *   <button type="button" class="botao" id="compartilhar">Compartilhar resultado</button>
 *
 * JS:
 *   import { ligarCompartilhar, avisar } from '/js/compartilhar.js';
 *   ligarCompartilhar(document.querySelector('#compartilhar'), {
 *     titulo: 'Vale mais CLT ou PJ?',
 *     texto: () => `No PJ sobram R$ 1.200 a mais por mês. Veja a conta:`,  // texto ou função
 *     // url: () => location.href  (padrão: o endereço atual, com o # do estado)
 *   });
 *   avisar('Pronto');  // o mesmo aviso curto, para outros usos
 *
 * Como funciona:
 *   1. Com Web Share API (quase todo celular): abre a folha de compartilhar do sistema
 *      (WhatsApp, Telegram…). Se a pessoa cancelar, nada acontece.
 *   2. Sem ela (a maioria dos computadores): copia o link e mostra "Link copiado" por 2,5 s,
 *      num aviso que leitor de tela também anuncia (role="status").
 *   3. Se nem copiar der (navegador antigo, permissão negada): mostra o link num aviso para copiar à mão.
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

/** Mostra um aviso curto embaixo da tela. */
export function avisar(mensagem, { duracao = 2500 } = {}) {
  const aviso = pegarAviso();
  aviso.textContent = mensagem;
  // Força o navegador a ver o estado "escondido" antes, para a transição rodar de novo.
  aviso.removeAttribute('data-visivel');
  void aviso.offsetWidth;
  aviso.setAttribute('data-visivel', '');
  clearTimeout(temporizador);
  temporizador = setTimeout(() => aviso.removeAttribute('data-visivel'), duracao);
}

async function copiar(texto) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(texto);
      return true;
    }
  } catch {
    /* cai no plano C */
  }
  try {
    const area = document.createElement('textarea');
    area.value = texto;
    area.setAttribute('readonly', '');
    area.className = 'so-leitor';
    document.body.append(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

const valor = (x) => (typeof x === 'function' ? x() : x);

export function ligarCompartilhar(botao, { titulo = document.title, texto = '', url = () => location.href } = {}) {
  botao.addEventListener('click', async () => {
    const dados = { title: valor(titulo), text: valor(texto), url: valor(url) };
    if (navigator.share && (!navigator.canShare || navigator.canShare(dados))) {
      try {
        await navigator.share(dados);
        return;
      } catch (erro) {
        if (erro?.name === 'AbortError') return; // a pessoa fechou a folha de compartilhar
      }
    }
    if (await copiar(dados.url)) {
      avisar('Link copiado. É só colar na conversa.');
    } else {
      avisar(`Copie o link: ${dados.url}`, { duracao: 8000 });
    }
  });
}
