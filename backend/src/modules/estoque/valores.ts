/** Valores de um pedido: materiais (preço e custo do dia em que foram usados) + mão de obra. */
export function totalsOf(r: { laborCents: number; materials: { quantity: number; unitPriceCents: number; unitCostCents: number }[] }) {
  const materialsCents = r.materials.reduce((sum, m) => sum + Math.round(m.quantity * m.unitPriceCents), 0);
  const costCents = r.materials.reduce((sum, m) => sum + Math.round(m.quantity * m.unitCostCents), 0);
  return { materialsCents, laborCents: r.laborCents, totalCents: materialsCents + r.laborCents, costCents };
}

/** 1250 → "R$ 12,50" */
export const formatBRL = (cents: number) => (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export const BILLING_LABEL: Record<string, string> = { pendente: 'Pendente', faturado: 'Faturado', pago: 'Pago' };
