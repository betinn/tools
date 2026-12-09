/**
 * Prévia do cartão "Vale mais CLT ou PJ?" na inicial (ver js/inicio.js).
 * O número digitado é o salário de carteira; a prévia diz quanto pedir como PJ para valer a pena,
 * com os mesmos padrões da ferramenta (Simples com fator R, 30 dias parado, 10% de margem).
 * O link leva os dois números (#clt=…&pj=…): a calculadora abre já com a comparação nesse valor.
 */
import { contaClt, valorPjPara, arredondarPedido, PADROES } from '../../clt-x-pj/conta.js';

export default function previa(salario) {
  const clt = contaClt({ salario });
  const detalhes = { ferias: PADROES.ferias, regime: PADROES.regime, proLabore: null, contador: null, custos: 0, dependentes: 0 };
  const exato = valorPjPara(clt.total * (1 + PADROES.margem), detalhes);
  if (exato == null) return null;
  const pedido = arredondarPedido(exato);
  return {
    antes: 'Se for salário de carteira, para trocar por PJ peça pelo menos',
    valor: pedido,
    depois: 'por mês',
    href: `/clt-x-pj/#clt=${salario}&pj=${pedido}`,
  };
}
