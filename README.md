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
<tr><th>Caminho</th><th>Pergunta</th><th>Situação</th></tr>
</thead>
<tbody>

<!-- ferramenta: clt-x-pj -->
<tr><td><code>/clt-x-pj</code></td><td>Vale mais CLT ou PJ?</td><td>em breve</td></tr>
<!-- /ferramenta: clt-x-pj -->

<!-- ferramenta: mei -->
<tr><td><code>/mei</code></td><td>Quanto custa ser MEI?</td><td>em breve</td></tr>
<!-- /ferramenta: mei -->

<!-- ferramenta: preco-de-freela -->
<tr><td><code>/preco-de-freela</code></td><td>Quanto cobrar pelo meu freela?</td><td>em breve</td></tr>
<!-- /ferramenta: preco-de-freela -->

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
index.html          página inicial: a lista das ferramentas
404.html            página de "não encontrada"
clt-x-pj/           uma pasta por ferramenta, com index.html (e o CSS e JS só dela)
mei/
preco-de-freela/
css/base.css        tokens (cores, espaço, tipografia, raios, sombras, movimento) e peças visuais comuns
css/inicio.css      só da inicial, das páginas provisórias e da 404
js/                 peças comuns (módulos ES), cada uma documentada no topo do arquivo
img/                favicon, ícone e imagem de prévia (og.png, 1200x630)
tests/              testes (node --test)
sitemap.xml, robots.txt, favicon.ico
```

## Para quem vai criar uma ferramenta

1. **A pasta é sua.** Substitua a pasta da ferramenta inteira (`clt-x-pj/`, `mei/` ou
   `preco-de-freela/`). Hoje ela tem uma página provisória de "em breve". CSS e JS só da ferramenta ficam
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
4. **Peças comuns em `js/`** (importe com caminho absoluto, `import … from '/js/….js'`):
   - `dinheiro.js`: `formatarReal`, `formatarPorcentagem`, `lerReal`, `arredondar`.
   - `campo-dinheiro.js`: `ligarCampoDinheiro(input, { aoMudar })`, máscara de real para o teclado do
     celular (`inputmode="decimal"`), que aceita colar e não faz o cursor pular.
   - `estado-url.js`: `lerEstado`, `escreverEstado`. O estado vai no fragmento (`#salario=5000`), com
     `history.replaceState`. Nunca na query string.
   - `compartilhar.js`: `ligarCompartilhar(botao, { titulo, texto })`. Web Share API, com cópia do link e
     aviso "Link copiado" como plano B.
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
6. **Pôr a ferramenta na inicial.** Em `index.html` e na tabela deste README, troque **só o seu bloco**,
   entre `<!-- ferramenta: <nome> -->` e `<!-- /ferramenta: <nome> -->`: troque o selo "em breve" pela
   seta (`<span class="cartao-seta" aria-hidden="true">→</span>`, como nas páginas provisórias) e ajuste
   o texto, se quiser. Na tabela acima, "em breve" vira "no ar". Não mexa nos blocos das outras ferramentas nem nas linhas entre eles; assim os
   merges não brigam. O `sitemap.xml` já tem os três caminhos e não precisa mudar.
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
8. **Rodapé.** Toda página tem o rodapé com a data da conferência dos valores, igual ao da inicial:
   `<p data-conferido>Valores de 2026, conferidos em 08/12/2026, …</p>` e
   `<script type="module" src="/js/rodape.js"></script>`, mais o aviso de que a conta é uma estimativa e
   não substitui um contador.
9. **Celular primeiro e acessível.** Teste em 375 px e no computador; rótulo em todo campo, contraste AA,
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
