/**
 * Prévia do cartão "Quanto vou receber se sair do emprego? E o 13º?" na inicial (ver js/inicio.js).
 * O número digitado é o salário de carteira; a prévia mostra o 13º de 2026 do ano inteiro, já sem
 * INSS e imposto de renda. O link abre a rescisão (o cartão e o atalho "Vou sair do emprego" levam
 * para lá) com o salário já posto também no modo "só o 13º", que fica a um toque. O atalho
 * "Chegou o 13º" abre direto no modo 13º (situacoes, ver js/inicio.js).
 */
import { calcularDecimo } from '../../rescisao/conta.js';

export default function previa(salario) {
  if (!(salario > 0)) return null;
  const r = calcularDecimo({ salario });
  return {
    antes: 'Se for salário de carteira, o 13º do ano inteiro dá',
    valor: r.liquido,
    depois: 'já sem INSS e imposto de renda',
    href: `/rescisao/#sal=${salario}&s13=${salario}`,
    situacoes: { 'Chegou o 13º': `/rescisao/#modo=13&s13=${salario}&sal=${salario}` },
  };
}
