export type BenefitCustomer = {
  id: string
  nome: string
  telefone: string | null
  cpf_cnpj: string | null
}

export type BenefitVehicle = {
  id: string
  placa: string
  marca: string | null
  modelo: string | null
  ano: string | null
}

export type BenefitStatus = 'ativo' | 'esgotado' | 'vencido' | 'cancelado'

export type BenefitContract = {
  id: string
  numero: number
  veiculo_id: string
  beneficiario_nome: string
  beneficiario_documento: string
  beneficiario_telefone: string | null
  veiculo_descricao: string
  veiculo_placa: string
  texto_versao: string
  data_servico: string
  assinado_em: string
  valido_ate: string
  usos_total: number
  usos_restantes: number
  situacao: BenefitStatus
  cancelamento_motivo: string | null
}

export type BenefitUse = {
  id: string
  contrato_id: string
  os_id: string | null
  os_numero: string | null
  servico_nome: string
  utilizado_em: string
  estornado_em: string | null
  estorno_motivo: string | null
}

export const BENEFIT_STATUS_LABELS: Record<BenefitStatus, string> = {
  ativo: 'Ativo',
  esgotado: 'Esgotado',
  vencido: 'Vencido',
  cancelado: 'Cancelado',
}

const TIME_ZONE = 'America/Sao_Paulo'

export function onlyDigits(value: string | null | undefined) {
  return (value || '').replace(/\D/g, '')
}

// Mesma exigência da função ativar_beneficio no banco.
export function hasValidDocumentLength(value: string | null | undefined) {
  return [11, 14].includes(onlyDigits(value).length)
}

export function formatDocument(value: string) {
  const digits = onlyDigits(value)
  if (digits.length === 11) return digits.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4')
  if (digits.length === 14) return digits.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5')
  return value
}

export function todayInSaoPaulo(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(now)
}

// Datas sem hora são formatadas sem Date, para não mudarem de dia pelo fuso.
export function formatBenefitDate(value: string) {
  const day = value.length === 10 ? value : todayInSaoPaulo(new Date(value))
  return day.split('-').reverse().join('/')
}

export function getVehicleLabel(vehicle: BenefitVehicle) {
  return [vehicle.placa, vehicle.marca, vehicle.modelo, vehicle.ano].filter(Boolean).join(' - ')
}

export function normalizeBenefitSearch(value: string | null | undefined) {
  return (value || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()
}

/** Padrão ILIKE tolerante a acentos, sem caracteres especiais vindos da busca. */
export function getNamePattern(value: string) {
  return `%${normalizeBenefitSearch(value).replace(/[^a-z0-9]+/g, '%').replace(/[aeioucn]/g, '_')}%`
}

/** Encontra CPF, telefone e placa gravados com ou sem pontuação. */
export function getCompactPattern(value: string) {
  return `%${normalizeBenefitSearch(value).replace(/[^a-z0-9]/g, '').split('').join('%')}%`
}

export function compactText(value: string | null | undefined) {
  return normalizeBenefitSearch(value).replace(/[^a-z0-9]/g, '')
}
