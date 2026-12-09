/**
 * Prévia do cartão "Quanto custa ser MEI?" na inicial (ver js/inicio.js).
 * O número digitado é o faturamento do mês; a prévia diz quanto ele ocupa do limite do MEI no ano.
 * O link abre a ferramenta no modo "vou abrir o MEI" com esse faturamento mensal (#ab=-1&m=…).
 */
import { MEI } from '../fiscal-2026.js';
import { formatarReal } from '../dinheiro.js';

export default function previa(mensal) {
  const ano = mensal * 12;
  const href = `/mei/#ab=-1&m=${mensal}`;
  const limite = formatarReal(MEI.limiteAnual, { centavos: false });
  if (ano > MEI.limiteAnual) {
    return {
      antes: `Se for faturamento, passa do limite do MEI (${limite} no ano):`,
      valor: ano,
      depois: 'em 12 meses',
      href,
    };
  }
  return {
    antes: 'Se for faturamento, cabe no MEI e usa',
    valor: ano / MEI.limiteAnual,
    formato: 'porcentagem',
    depois: `do limite de ${limite} no ano`,
    href,
  };
}
