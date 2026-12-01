export type OrderBenefit = {
  remaining: number
  total: number
  validUntil: string
  serviceIds: string[]
}

type CoverageInput = {
  serviceIds: string[]
  benefit: OrderBenefit | null
  /** Definido para OS já finalizada: o que foi cobrado ou concedido não muda sozinho. */
  frozenServiceIds: string[] | null
}

export function getCoveredServiceIds({ serviceIds, benefit, frozenServiceIds }: CoverageInput): string[] {
  const unique = [...new Set(serviceIds)]
  if (frozenServiceIds) return unique.filter((id) => frozenServiceIds.includes(id))
  if (!benefit) return []
  return unique.filter((id) => benefit.serviceIds.includes(id)).slice(0, benefit.remaining)
}

export function sameServiceIds(left: string[], right: string[]) {
  return left.length === right.length && left.every((id) => right.includes(id))
}

/** Uma unidade grátis por serviço. O valor digitado volta se o benefício deixar de valer. */
export function applyBenefit<T extends { servico_id: string; valor: string; quantidade: string }>(
  services: T[],
  coveredIds: string[],
): T[] {
  return services.map((item) => coveredIds.includes(item.servico_id) ? { ...item, valor: '0', quantidade: '1' } : item)
}

/** Serviço que seria grátis, perdeu o benefício e ficaria sem cobrança por falta de valor. */
export function findUnpricedService<T extends { servico_id: string; valor: string }>(
  services: T[],
  previouslyCoveredIds: string[],
  coveredIds: string[],
) {
  return services.find((item) =>
    previouslyCoveredIds.includes(item.servico_id)
    && !coveredIds.includes(item.servico_id)
    && !item.valor.trim())
}
