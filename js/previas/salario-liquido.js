/**
 * Prévia do cartão "Quanto cai na minha conta?" na inicial (ver js/inicio.js).
 * O número digitado é o salário bruto de carteira; a prévia diz o líquido do mês, sem dependentes nem
 * outros descontos (INSS e IR de 2026, com a redução da Lei 15.270/2025).
 * O link leva o salário (#salario=…): a calculadora abre já com a conta linha por linha.
 */
import { contaLiquido } from '../../salario-liquido/conta.js';

export default function previa(salario) {
  if (!(salario > 0)) return null;
  const { liquido } = contaLiquido({ salario });
  return {
    antes: 'Se for salário bruto de carteira, caem na conta',
    valor: Math.max(0, liquido),
    depois: 'por mês, já sem INSS e IR',
    href: `/salario-liquido/#salario=${salario}`,
  };
}
