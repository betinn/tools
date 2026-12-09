# tools

Ferramentas pequenas e gratuitas de [rascunhos.app](https://rascunhos.app), servidas em
`tools.rascunhos.app`. Cada ferramenta tem o próprio caminho, em português, como
`tools.rascunhos.app/clt-x-pj`.

Tudo roda no navegador de quem usa. Não há backend, conta nem envio de dados: as contas são feitas no
aparelho e nada sai dele.

São arquivos estáticos, sem build e sem dependências.

## Ferramentas

| Caminho | O que faz | Situação |
| --- | --- | --- |
| `/clt-x-pj` | compara CLT, PJ e MEI para o mesmo trabalho | em preparação |

## Como rodar

Sirva a pasta com qualquer servidor estático:

```bash
python -m http.server 8733
```

Depois abra `http://localhost:8733`.

## Como organizar

- Cada ferramenta fica numa pasta com o nome do caminho dela (`clt-x-pj/`), com um `index.html`.
- O `index.html` da raiz lista as ferramentas.
- O que for comum a mais de uma ferramenta fica em `css/` e `js/` na raiz.
- Caminho, título e texto em português: é isso que as pessoas digitam na busca.

## Publicação

A publicação acontece quando um pull request de um branch `deploy/…` entra no `main`. O workflow
[`deploy`](.github/workflows/deploy.yml) empacota os arquivos e envia para o servidor. Pull requests de
outros branches não publicam nada.

O `main` só recebe mudanças por pull request.
