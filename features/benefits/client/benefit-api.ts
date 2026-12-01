import { supabase } from '@/lib/supabaseClient'
import {
  compactText,
  getCompactPattern,
  getNamePattern,
  normalizeBenefitSearch,
  onlyDigits,
  type BenefitContract,
  type BenefitCustomer,
  type BenefitUse,
  type BenefitVehicle,
} from '@/features/benefits/domain/benefit'

const CUSTOMER_FIELDS = 'id,nome,telefone,cpf_cnpj'
const SEARCH_LIMIT = 200
const RESULT_LIMIT = 30

export async function searchBenefitCustomers(term: string): Promise<BenefitCustomer[]> {
  const compact = compactText(term)
  const digits = onlyDigits(term)
  const customersQuery = () => supabase.from('clientes').select(CUSTOMER_FIELDS).order('nome').limit(SEARCH_LIMIT)

  const [byName, byDocument, byPhone, byPlate] = await Promise.all([
    customersQuery().ilike('nome', getNamePattern(term)),
    digits ? customersQuery().ilike('cpf_cnpj', getCompactPattern(digits)) : { data: [], error: null },
    digits ? customersQuery().ilike('telefone', getCompactPattern(digits)) : { data: [], error: null },
    supabase.from('veiculos').select(`placa,clientes!inner(${CUSTOMER_FIELDS})`)
      .ilike('placa', getCompactPattern(term)).limit(SEARCH_LIMIT),
  ])

  const failed = [byName, byDocument, byPhone, byPlate].find((result) => result.error)
  if (failed?.error) throw failed.error

  const words = normalizeBenefitSearch(term).split(/[^a-z0-9]+/).filter(Boolean)
  const matches: BenefitCustomer[] = [
    ...((byName.data || []) as BenefitCustomer[]).filter((item) => {
      const name = normalizeBenefitSearch(item.nome)
      return words.every((word) => name.includes(word))
    }),
    ...((byDocument.data || []) as BenefitCustomer[]).filter((item) => onlyDigits(item.cpf_cnpj).includes(digits)),
    ...((byPhone.data || []) as BenefitCustomer[]).filter((item) => onlyDigits(item.telefone).includes(digits)),
    ...((byPlate.data || []) as unknown as { placa: string; clientes: BenefitCustomer }[])
      .filter((item) => compactText(item.placa).includes(compact))
      .map((item) => item.clientes),
  ]

  return [...new Map(matches.map((item) => [item.id, item])).values()].slice(0, RESULT_LIMIT)
}

export async function loadCustomerBenefits(customerId: string) {
  const [vehicles, contracts] = await Promise.all([
    supabase.from('veiculos').select('id,placa,marca,modelo,ano').eq('cliente_id', customerId).order('placa'),
    supabase.from('beneficio_contratos_saldo').select('*').eq('cliente_id', customerId).order('numero', { ascending: false }),
  ])
  if (vehicles.error) throw vehicles.error
  if (contracts.error) throw contracts.error

  const contractRows = (contracts.data || []) as BenefitContract[]
  let uses: BenefitUse[] = []
  if (contractRows.length > 0) {
    const result = await supabase.from('beneficio_usos')
      .select('id,contrato_id,os_id,os_numero,servico_nome,utilizado_em,estornado_em,estorno_motivo')
      .in('contrato_id', contractRows.map((item) => item.id))
      .order('utilizado_em')
    if (result.error) throw result.error
    uses = (result.data || []) as BenefitUse[]
  }

  return { vehicles: (vehicles.data || []) as BenefitVehicle[], contracts: contractRows, uses }
}

export async function saveCustomerDocument(customerId: string, document: string) {
  // single() também acusa quando nenhuma linha pôde ser alterada.
  const { error } = await supabase.from('clientes').update({ cpf_cnpj: document })
    .eq('id', customerId).select('id').single()
  if (error) throw error
}

export async function cancelBenefit(contractId: string, reason: string) {
  const { error } = await supabase.rpc('cancelar_beneficio', { p_contrato_id: contractId, p_motivo: reason })
  if (error) throw error
}

const ACTIVE_PAGE_SIZE = 500

export async function loadActiveBenefitCustomerIds(): Promise<Set<string>> {
  const ids = new Set<string>()
  for (let offset = 0; ; offset += ACTIVE_PAGE_SIZE) {
    const { data, error } = await supabase.from('beneficio_contratos_saldo').select('cliente_id')
      .eq('situacao', 'ativo').order('numero').range(offset, offset + ACTIVE_PAGE_SIZE - 1)
    if (error) throw error
    for (const row of data || []) ids.add(row.cliente_id as string)
    if ((data || []).length < ACTIVE_PAGE_SIZE) return ids
  }
}

export async function activateBenefit(customerId: string, vehicleId: string, serviceDate: string) {
  const { error } = await supabase.rpc('ativar_beneficio', {
    p_cliente_id: customerId,
    p_veiculo_id: vehicleId,
    p_data_servico: serviceDate,
  })
  if (error) throw error
}
