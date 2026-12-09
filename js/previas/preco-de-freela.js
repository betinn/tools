/**
 * Prévia do cartão "Quanto cobrar pelo meu freela?" na inicial (ver js/inicio.js).
 * O número digitado é o que a pessoa quer que sobre por mês; a prévia dá o preço da hora com os
 * padrões da ferramenta (8 h por dia, 30% do tempo sem faturar, custos e imposto).
 */
import { calcularPreco } from '../../preco-de-freela/conta.js';

export default function previa(liquido) {
  const r = calcularPreco({ liquido });
  if (!r || r.erro) return null;
  return {
    antes: 'Se for o que quer que sobre no mês, cobre',
    valor: r.hora,
    depois: 'por hora',
    centavos: true,
    href: `/preco-de-freela/#liquido=${liquido}`,
  };
}
