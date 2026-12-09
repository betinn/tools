# tools

Ferramentas pequenas e gratuitas de [rascunhos.app](https://rascunhos.app), servidas em
`tools.rascunhos.app`. Cada ferramenta tem o próprio caminho, em português, como
`tools.rascunhos.app/clt-x-pj`.

Tudo roda no navegador de quem usa. Não há backend, conta nem envio de dados: as contas são feitas no
aparelho e nada sai dele.

São arquivos estáticos, sem build e sem dependências.

## Ferramentas

<!-- Tabela em HTML para cada ferramenta ter o próprio bloco, separado por linhas que não mudam. -->
<table>
<thead>
<tr><th>Caminho</th><th>Nome (menu)</th><th>Linha de apoio</th><th>Situação</th></tr>
</thead>
<tbody>

<!-- ferramenta: salario-liquido -->
<tr><td><code>/salario-liquido</code></td><td>Salário líquido</td><td>Quanto sobra do salário CLT depois do INSS e do IR</td><td>no ar</td></tr>
<!-- /ferramenta: salario-liquido -->

<!-- ferramenta: rescisao -->
<tr><td><code>/rescisao</code></td><td>Rescisão e 13º</td><td>Quanto você recebe ao sair do emprego e no 13º</td><td>no ar</td></tr>
<!-- /ferramenta: rescisao -->

<!-- ferramenta: clt-x-pj -->
<tr><td><code>/clt-x-pj</code></td><td>CLT x PJ</td><td>Qual paga mais: carteira assinada ou PJ</td><td>no ar</td></tr>
<!-- /ferramenta: clt-x-pj -->

<!-- ferramenta: mei -->
<tr><td><code>/mei</code></td><td>MEI: DAS e limite</td><td>Valor do boleto do mês e quanto falta para o limite</td><td>no ar</td></tr>
<!-- /ferramenta: mei -->

</tbody>
</table>

## Como rodar

Sirva a pasta com qualquer servidor estático:

```bash
python -m http.server 8733
```

Depois abra `http://localhost:8733`. Os caminhos do site são absolutos (`/css/base.css`), então sirva a
raiz do repositório, não uma subpasta.

## Testes

As contas (INSS, IRRF, Simples, MEI) e as peças que não dependem da página têm testes em `tests/`, com o
executor de testes do próprio Node (versão 22 ou mais nova), sem instalar nada:

```bash
node --test
```

Cada teste de conta traz no comentário o exemplo feito à mão, com os números. A pasta `tests/` não vai
para o servidor.

## Estrutura

```
index.html          página central: o menu de ferramentas (um bloco por calculadora e as Tabelas 2026)
404.html            página de "não encontrada", com o mesmo menu (leva /MEI e /Clt-X-Pj para o endereço certo)
clt-x-pj/           uma pasta por ferramenta, com index.html (e o CSS e JS só dela)
mei/
salario-liquido/
rescisao/
css/base.css        tokens (cores, espaço, tipografia, raios, sombras, movimento) e peças visuais comuns
css/menu.css        o menu da inicial e da 404
css/inicio.css      peças de texto da página /tabelas-2026/ (título, números, perguntas)
css/veja-tambem.css o bloco "Veja também" no fim de cada ferramenta
tabelas-2026/       página de referência com as tabelas oficiais de 2026 (INSS, IR, MEI, FGTS, Simples)
js/                 peças comuns (módulos ES), cada uma documentada no topo do arquivo
img/                favicon, ícone e imagem de prévia (og.png, 1200x630)
tests/              testes (node --test)
sitemap.xml, robots.txt, favicon.ico
```

## Para quem vai criar uma ferramenta

1. **A pasta é sua.** Cada ferramenta tem a pasta dela (`clt-x-pj/`, `mei/`, `rescisao/`,
   `salario-liquido/`). CSS e JS só da ferramenta ficam
   dentro da pasta (`clt-x-pj/clt-x-pj.css`, `clt-x-pj/clt-x-pj.js`).
2. **CSP restrita.** O servidor manda `script-src 'self'; style-src 'self'`: nada de `<script>` com código
   no HTML, nada de `style=""`, nada de CDN ou fonte externa. Todo JS e CSS em arquivo. Mexer no estilo
   pelo JS (`el.style.transform = …`) pode. O JSON-LD (`<script type="application/ld+json">`) pode.
   Cada página abaixo de 100 KB sem imagens.
3. **Cor e tokens.** Ponha `class="ferramenta-<nome>"` no `<body>`: isso liga `--cor` e `--cor-tinta`
   (tinta legível sobre a cor). Use os tokens de `css/base.css` (`--e-1` a `--e-8`, `--texto-*`,
   `--titulo-*`, `--raio-*`, `--curva-encaixe`, `--dur-*`) em vez de números soltos. Peças prontas:
   `.moldura`, `.topo`, `.rodape`, `.botao`, `.selo`, `.campo`, `.resultado`, `.aviso`, `.barra-acao` e o
   layout `.layout-ferramenta` (entradas à esquerda, resultado fixo à direita no computador; no celular,
   uma coluna com a ação presa embaixo). Nada de coluna estreita centralizada.
   - **Moldura:** topo, `main` e rodapé com `class="moldura"` ocupam a tela toda até 1680px, com a mesma
     margem dos dois lados (56px em 1440px); acima disso, sobra o mesmo espaço dos dois lados. Não mude
     `--largura-max` na ferramenta: assim todas as páginas ficam iguais.
   - **Texto:** `--texto-p` (16px) é o menor texto de leitura (ajuda dos campos, notas, rodapé), e
     `--texto-3`, o cinza dessas ajudas, passa de 7:1 sobre os três fundos. Não use tamanho menor que
     `--texto-p` nem cinza mais escuro que `--texto-3` para texto que a pessoa precisa ler.
   - **Barra presa (`.barra-acao`):** para o campo focado não ficar atrás dela no celular, o `base.css`
     já dá a folga em cada elemento (`scroll-margin-bottom: var(--folga-barra)`, 120px). Para outra
     altura, troque só o token: `html { --folga-barra: 104px; }`. Nunca use `scroll-padding-bottom` no
     `html`: com ele, focar um botão da própria barra (Tab, leitor de tela) faz a página pular.
     Com letra grande ou tela baixa (`@media (max-height: 37.5em), (max-width: 19em)`: a fonte padrão em
     24px, o zoom de 150% ou o celular deitado), a barra deixa de ser presa e fica no lugar dela na
     página, porque presa tomaria um quarto da tela. Se a ferramenta muda algo nesse caso (a frase da
     barra quebrar a linha, por exemplo), repita a mesma condição.
   - **Letra grande e zoom (WCAG 1.4.10):** nada pode ficar mais largo que a tela até o zoom de 200% no
     celular (188px de largura). Em grade, use `minmax(0, 1fr)`, nunca `1fr` sozinho nem coluna sem
     tamanho (`grid-template-columns` vazio): os dois deixam o conteúdo mais comprido alargar a página.
     Em flex com texto, `min-width: 0` e `flex-wrap: wrap`. Nada de `white-space: nowrap` em frase, só
     em número curto. Para mudar o layout quando falta espaço, meça em letras (`@media (max-width: 19em)`):
     a régua acompanha a fonte padrão e o zoom. O `base.css` já cuida de `.topo`, `.campo` (o número
     aparece inteiro), `.resultado`, `.barra-acao`, `<fieldset>` e da quebra de palavra comprida.
4. **Peças comuns em `js/`** (importe com caminho absoluto, `import … from '/js/….js'`):
   - `dinheiro.js`: `formatarReal`, `formatarPorcentagem`, `lerReal`, `arredondar`.
   - `campo-dinheiro.js`: `ligarCampoDinheiro(input, { aoMudar })`, máscara de real para o teclado do
     celular (`inputmode="decimal"`), que aceita colar e não faz o cursor pular. Se a pessoa digitou
     antes de o JS chegar (internet lenta), o que ela digitou vale: os `definir()` da montagem da página
     não apagam o texto, e o campo chama `aoMudar` logo depois. Para isso funcionar, ligue os campos e
     monte o estado do link no mesmo passo síncrono do módulo (sem `await` no meio).
   - `estado-url.js`: `lerEstado`, `escreverEstado`, `aoMudarEstado`. O estado vai no fragmento
     (`#salario=5000`), com `history.replaceState`. Nunca na query string. Só fragmento com "=" é estado:
     links de âncora da página (`#resultado`, `#conteudo`, "Pular para…", "ver a conta") rolam até o
     alvo e põem o foco nele sem trocar o endereço, então o link continua com os números, o
     Compartilhar leva a conta e nada zera. Se o `#` virar uma âncora mesmo assim (digitada no
     endereço), os números voltam sozinhos e o `aoMudarEstado` não é chamado. A ferramenta não precisa
     fazer nada para isso; um clique que ela já trata com `preventDefault()` fica como está.
   - `compartilhar.js`: `ligarCompartilhar(botao, { titulo, texto, url })`. `texto` é uma frase curta com
     o resultado, texto ou função (`() => 'O PJ rende R$ 7.738 a mais por ano nesta conta. Veja:'`), sem
     o link. Vai para a conversa a frase e, na linha de baixo, o link: na folha do Web Share (celular) e
     na cópia com o aviso "Texto e link copiados" (computador). Sem `texto`, vai só o link. Também
     exporta `copiarTexto(texto)` (copia sem rolar a página; use nos botões "Copiar texto"),
     `avisar(mensagem)` e `montarMensagem(texto, url)`.
   - `resultado.js`: `criarResultado(el).mostrar({ valor, frase, passos })`. Número grande que rola até o
     valor novo e a conta explicada passo a passo.
   - `animacao.js`: `animar`, `encaixar`, `crescer` (barras), `contar`, `semMovimento`. Só `transform` e
     `opacity`, e nada se a pessoa pede menos movimento.
   - `fiscal-2026.js`: todos os números oficiais de 2026, cada um com a fonte e a data da consulta.
     Nunca ponha um número fiscal solto na ferramenta: importe daqui (e, se faltar um, acrescente aqui com
     a fonte oficial).
   - `impostos.js`: `inssEmpregado`, `inssProLabore`, `irrfMensal` (com a redução de 2026),
     `aliquotaEfetivaSimples`, `simplesNacional` (fator R), `dasMei`, `limiteMei`, `situacaoMei`.
   - `rodape.js`: preenche o rodapé com a data da conferência.
   Cada arquivo tem no topo um exemplo de uso.
5. **Testes.** Toda conta nova ganha um teste em `tests/<ferramenta>.test.mjs` com um exemplo feito à mão,
   os números no comentário.
6. **Pôr a ferramenta no menu.** A inicial (`index.html`) e a 404 (`404.html`) são um menu: um bloco
   tocável por calculadora, entre `<!-- ferramenta: <nome> -->` e `<!-- /ferramenta: <nome> -->`, e as
   Tabelas 2026 num bloco à parte, depois da grade. Quando a ferramenta for ao ar, nos dois arquivos:
   - copie um bloco e troque o nome, o `href`, o ícone e os textos:
     ```html
     <!-- ferramenta: <nome> -->
     <li class="ferramenta-<nome>">
       <a class="menu-item" href="/<nome>/">
         <svg class="menu-icone" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">…</svg>
         <span class="menu-nome">Nome: o que a ferramenta é</span>
         <span class="menu-frase">Linha de apoio: o que ela responde</span>
         <svg class="menu-seta" …><path d="M9 6l6 6-6 6"/></svg>
       </a>
     </li>
     <!-- /ferramenta: <nome> -->
     ```
     O ícone é SVG no próprio HTML, de 24 × 24, só com traço (`stroke="currentColor"`) e atributos de
     apresentação: a CSP barra `style=` e `<style>`. A cor vem de `--cor-<nome>` em `css/base.css`
     (acrescente lá as duas variáveis e a classe `.ferramenta-<nome>`, como as outras).
   - o nome diz o que a ferramenta é, nunca uma pergunta ("Salário líquido", e não "Quanto cai na
     minha conta?"). A linha de apoio, curta, diz o que ela responde. Use o mesmo nome e a mesma linha
     em todo lugar: menu, 404, `ItemList`, "Veja também" das outras páginas e a tabela deste README.
     A grade se arruma sozinha para qualquer quantidade (2 colunas no celular e no tablet, uma linha
     no computador).
   - acrescente a linha da ferramenta na tabela deste README;
   - acrescente a linha da ferramenta no `sitemap.xml`, com o `lastmod` do dia
     (`<url><loc>https://tools.rascunhos.app/<nome>/</loc><lastmod>AAAA-MM-DD</lastmod></url>`);
   - no JSON-LD do `<head>` da inicial, acrescente um `ListItem` no `ItemList`, na mesma posição do menu
     (as Tabelas 2026 ficam por último).
   - em `tests/inicio.test.mjs`, ponha a página em `ORDEM` e o nome e a linha em `NOMES`. O teste
     confere que o menu (inicial e 404), o sitemap e o `ItemList` têm as mesmas páginas, na mesma
     ordem, nos dois sentidos, e que o "Veja também" de cada página usa os mesmos nomes.

   Ferramenta que ainda não está no ar não entra no menu (nem com `hidden`).

7. **SEO de cada ferramenta.** `<title>` e `meta description` próprios, `<link rel="canonical">` com a
   barra no fim (`https://tools.rascunhos.app/mei/`), Open Graph e Twitter card (pode usar
   `/img/og.png` ou uma imagem própria 1200x630 na pasta), `og:locale` `pt_BR`, e JSON-LD com
   `WebApplication` e `FAQPage`:

   ```html
   <script type="application/ld+json">
   {
     "@context": "https://schema.org",
     "@graph": [
       {
         "@type": "WebApplication",
         "name": "Calculadora CLT x PJ",
         "url": "https://tools.rascunhos.app/clt-x-pj/",
         "applicationCategory": "FinanceApplication",
         "operatingSystem": "Qualquer navegador",
         "inLanguage": "pt-BR",
         "isAccessibleForFree": true,
         "offers": { "@type": "Offer", "price": "0", "priceCurrency": "BRL" }
       },
       {
         "@type": "FAQPage",
         "mainEntity": [
           {
             "@type": "Question",
             "name": "Uma pergunta que as pessoas buscam?",
             "acceptedAnswer": { "@type": "Answer", "text": "A resposta curta, a mesma que aparece na página." }
           }
         ]
       }
     ]
   }
   </script>
   ```

   As perguntas do `FAQPage` precisam aparecer, com a mesma resposta, no texto visível da página.
   Acrescente também um `BreadcrumbList` (Calculadoras → a ferramenta) e, na imagem de prévia, use uma
   própria em `img/og-<nome>.png` (1200x630, no estilo das que já existem).

   **Veja também.** Entre o `</main>` e o rodapé, o bloco `<!-- veja-tambem -->` liga a ferramenta às
   outras e às tabelas de 2026 (estilo em `css/veja-tambem.css`, com o exemplo no topo do arquivo).
   Quando uma ferramenta nova for ao ar, ela ganha o próprio bloco; acrescentar o link dela nos blocos
   das outras fica para um PR à parte, para os merges não brigarem.
8. **Rodapé.** Toda página tem o rodapé com a data da conferência dos valores, igual ao da inicial:
   `<p data-conferido>Valores de 2026, conferidos em 08/12/2026, …</p>` e
   `<script type="module" src="/js/rodape.js"></script>`, mais o aviso de que a conta é uma estimativa e
   não substitui um contador.
9. **Celular primeiro e acessível.** Teste em 375 px e no computador, e também com letra grande: a fonte
   padrão do navegador em 24px e o zoom de 150% e 200% (no Playwright, janela de 250 px com
   `deviceScaleFactor: 1.5` e de 188 px com `2`); rótulo em todo campo, contraste AA,
   tudo pelo teclado, `prefers-reduced-motion` respeitado (o `base.css` e o `animacao.js` já cuidam disso
   se você usar as peças deles).

## Como organizar

- Cada ferramenta fica numa pasta com o nome do caminho dela (`clt-x-pj/`), com um `index.html`.
- O `index.html` da raiz lista as ferramentas.
- O que for comum a mais de uma ferramenta fica em `css/` e `js/` na raiz.
- Caminho, título e texto em português: é isso que as pessoas digitam na busca.

## Publicação

A publicação acontece quando um pull request de um branch `deploy/…` entra no `main`. O workflow
[`deploy`](.github/workflows/deploy.yml) empacota os arquivos (sem `README.md`, `docs/` e `tests/`) e
envia para o servidor. Pull requests de outros branches não publicam nada. Depois do deploy,
`https://tools.rascunhos.app/VERSAO` mostra o commit que está no ar.

O `main` só recebe mudanças por pull request.
