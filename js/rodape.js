/**
 * rodape.js: escreve no rodapé a data em que os valores fiscais foram conferidos.
 *
 * Toda página tem, no rodapé, um parágrafo assim (o texto do HTML já vem certo, para quem está sem JS;
 * este módulo só garante que ele acompanha js/fiscal-2026.js quando a data mudar):
 *   <p data-conferido>Valores de 2026, conferidos em 08/12/2026, em fontes oficiais (…).</p>
 *   <script type="module" src="/js/rodape.js"></script>
 * Para só a data dentro de outro texto (o rodapé da inicial), use <span data-conferido-data>08/12/2026</span>.
 */

import { ANO, CONFERIDO_EM_TEXTO } from './fiscal-2026.js';

for (const p of document.querySelectorAll('[data-conferido]')) {
  p.textContent = `Valores de ${ANO}, conferidos em ${CONFERIDO_EM_TEXTO}, em fontes oficiais (Receita Federal, INSS, Planalto).`;
}
for (const el of document.querySelectorAll('[data-conferido-data]')) el.textContent = CONFERIDO_EM_TEXTO;
