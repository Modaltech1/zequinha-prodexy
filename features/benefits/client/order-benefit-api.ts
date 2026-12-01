import { supabase } from '@/lib/supabaseClient'
import type { OrderBenefit } from '@/features/benefits/domain/order-benefit'

type ActiveContract = { usos_restantes: number; usos_total: number; valido_ate: string; criado_em: string }

/** orderCreatedAt nulo representa uma OS ainda não gravada. */
export async function loadOrderBenefit(
  customerId: string,
  vehicleId: string,
  orderCreatedAt: string | null,
): Promise<OrderBenefit | null> {
  const [contracts, services] = await Promise.all([
    supabase.from('beneficio_contratos_saldo').select('usos_restantes,usos_total,valido_ate,criado_em')
      .eq('cliente_id', customerId).eq('veiculo_id', vehicleId).eq('situacao', 'ativo').order('valido_ate'),
    supabase.from('servicos').select('id').eq('participa_beneficio', true),
  ])
  if (contracts.error) throw contracts.error
  if (services.error) throw services.error

  // A OS que deu direito ao contrato existe antes dele e não consome o saldo.
  const eligible = ((contracts.data || []) as ActiveContract[]).filter((item) =>
    !orderCreatedAt || Date.parse(item.criado_em) <= Date.parse(orderCreatedAt))
  if (eligible.length === 0) return null

  return {
    remaining: eligible.reduce((sum, item) => sum + item.usos_restantes, 0),
    total: eligible.reduce((sum, item) => sum + item.usos_total, 0),
    validUntil: eligible[0].valido_ate,
    serviceIds: ((services.data || []) as { id: string }[]).map((item) => item.id),
  }
}
