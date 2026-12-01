'use client'

import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@prodexy/ui'
import { Printer } from 'lucide-react'
import { formatOsNumber } from '@/lib/format-os-number'
import { activateBenefit, cancelBenefit, loadCustomerBenefits, saveCustomerDocument } from '@/features/benefits/client/benefit-api'
import {
  BENEFIT_STATUS_LABELS,
  formatBenefitDate,
  getVehicleLabel,
  hasValidDocumentLength,
  todayInSaoPaulo,
  type BenefitContract,
  type BenefitCustomer,
  type BenefitUse,
} from '@/features/benefits/domain/benefit'
import { printBenefitContract, type BenefitCopies } from '@/features/benefits/print/benefit-contract'

type BenefitDialogProps = {
  customer: BenefitCustomer | null
  canCancel?: boolean
  onClose: () => void
  onCustomerChanged?: () => void
}

type BenefitData = Awaited<ReturnType<typeof loadCustomerBenefits>>

export function BenefitDialog({ customer, canCancel = false, onClose, onCustomerChanged }: BenefitDialogProps) {
  return (
    <Dialog open={Boolean(customer)} onOpenChange={(open: boolean) => { if (!open) onClose() }}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-[560px]">
        <DialogHeader className="space-y-1">
          <DialogTitle>Benefício: 1 ano de alinhamento grátis</DialogTitle>
          <DialogDescription>{customer?.nome}</DialogDescription>
        </DialogHeader>
        {customer && <BenefitContent key={customer.id} customer={customer} canCancel={canCancel} onCustomerChanged={onCustomerChanged} />}
      </DialogContent>
    </Dialog>
  )
}

function BenefitContent({ customer, canCancel, onCustomerChanged }: { customer: BenefitCustomer; canCancel: boolean; onCustomerChanged?: () => void }) {
  const [data, setData] = useState<BenefitData | null>(null)
  const [vehicleId, setVehicleId] = useState('')
  const [serviceDate, setServiceDate] = useState(() => todayInSaoPaulo())
  const [document, setDocument] = useState(customer.cpf_cnpj || '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [cancelId, setCancelId] = useState<string | null>(null)
  const [cancelReason, setCancelReason] = useState('')
  const [success, setSuccess] = useState<string | null>(null)
  // Definido na abertura: salvar o CPF não deve desmontar o campo durante o envio.
  const [needsDocument] = useState(() => !hasValidDocumentLength(customer.cpf_cnpj))

  async function refresh() {
    const result = await loadCustomerBenefits(customer.id)
    setData(result)
    const available = getAvailableVehicles(result)
    setVehicleId(available.length === 1 ? available[0].id : '')
  }

  useEffect(() => {
    let current = true
    loadCustomerBenefits(customer.id)
      .then((result) => {
        if (!current) return
        setData(result)
        const available = getAvailableVehicles(result)
        if (available.length === 1) setVehicleId(available[0].id)
      })
      .catch((err) => {
        console.error('Erro ao carregar benefícios', err)
        if (current) setError('Não foi possível carregar os benefícios deste cliente.')
      })
    return () => { current = false }
  }, [customer.id])

  async function handleActivate(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setSuccess(null)

    if (!vehicleId) return setError('Selecione o veículo.')
    if (!serviceDate || serviceDate > todayInSaoPaulo()) return setError('Informe uma data do serviço que não esteja no futuro.')
    if (needsDocument && !hasValidDocumentLength(document)) return setError('Informe um CPF com 11 ou um CNPJ com 14 números.')

    setSaving(true)
    try {
      if (needsDocument) await saveCustomerDocument(customer.id, document.trim())
      await activateBenefit(customer.id, vehicleId, serviceDate)
    } catch (err: any) {
      console.error('Erro ao ativar benefício', err)
      setError(err?.message || 'Não foi possível ativar o benefício.')
      setSaving(false)
      return
    }

    // A ativação já foi gravada: falha ao recarregar não pode parecer falha ao ativar.
    setSuccess('Benefício ativado. A impressão do contrato é opcional.')
    try {
      await refresh()
    } catch (err) {
      console.error('Erro ao recarregar benefícios', err)
      setData(null)
      setError('O benefício foi ativado, mas a lista não recarregou. Feche e abra esta janela.')
    }
    setSaving(false)
    onCustomerChanged?.()
  }

  async function handleCancel(contractId: string) {
    setError(null)
    setSuccess(null)
    if (!cancelReason.trim()) return setError('Informe o motivo do cancelamento.')

    setSaving(true)
    try {
      await cancelBenefit(contractId, cancelReason.trim())
    } catch (err: any) {
      console.error('Erro ao cancelar benefício', err)
      setError(err?.message || 'Não foi possível cancelar o benefício.')
      setSaving(false)
      return
    }

    setCancelId(null)
    setCancelReason('')
    setSuccess('Benefício cancelado.')
    try {
      await refresh()
    } catch (err) {
      console.error('Erro ao recarregar benefícios', err)
      setData(null)
      setError('O benefício foi cancelado, mas a lista não recarregou. Feche e abra esta janela.')
    }
    setSaving(false)
    onCustomerChanged?.()
  }

  function handlePrint(contract: BenefitContract, copies: BenefitCopies) {
    setError(null)
    try {
      const uses = (data?.uses || []).filter((item) => item.contrato_id === contract.id && !item.estornado_em)
      if (!printBenefitContract(contract, uses, copies)) {
        setError('O navegador bloqueou a impressão. Permita janelas pop-up e tente novamente.')
      }
    } catch (err: any) {
      setError(err?.message || 'Não foi possível imprimir o contrato.')
    }
  }

  const available = data ? getAvailableVehicles(data) : []

  return (
    <div className="space-y-5">
      {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
      {success && <p role="status" className="rounded-lg border border-primary/20 bg-primary/5 p-3 text-sm">{success}</p>}
      {!data && !error && <p className="text-sm text-muted-foreground">Carregando benefícios...</p>}

      {data?.contracts.map((contract) => (
        <section key={contract.id} className="space-y-3 rounded-lg border p-4" aria-label={`Contrato ${contract.numero}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold">{[contract.veiculo_placa, contract.veiculo_descricao].filter(Boolean).join(' - ')}</p>
            <Badge variant={contract.situacao === 'ativo' ? 'default' : 'secondary'}>{BENEFIT_STATUS_LABELS[contract.situacao]}</Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            {contract.usos_restantes} de {contract.usos_total} disponíveis • válido até {formatBenefitDate(contract.valido_ate)}
          </p>
          {contract.situacao !== 'cancelado' && (
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" size="sm" className="gap-2" onClick={() => handlePrint(contract, 1)}>
                <Printer className="h-4 w-4" /> Imprimir 1 via
              </Button>
              <Button type="button" variant="outline" size="sm" className="gap-2" onClick={() => handlePrint(contract, 2)}>
                <Printer className="h-4 w-4" /> Imprimir 2 vias
              </Button>
            </div>
          )}
          <BenefitHistory uses={data.uses.filter((item) => item.contrato_id === contract.id)} />
          {contract.situacao === 'cancelado' && contract.cancelamento_motivo && (
            <p className="text-sm text-muted-foreground">Motivo: {contract.cancelamento_motivo}</p>
          )}
          {canCancel && contract.situacao === 'ativo' && cancelId !== contract.id && (
            <Button type="button" variant="outline" size="sm" className="text-destructive" onClick={() => { setCancelId(contract.id); setCancelReason('') }}>
              Cancelar benefício
            </Button>
          )}
          {cancelId === contract.id && (
            <div className="space-y-2 border-t pt-3">
              <Label htmlFor="benefit_cancel_reason">Motivo do cancelamento</Label>
              <Input id="benefit_cancel_reason" value={cancelReason} onChange={(event: ChangeEvent<HTMLInputElement>) => setCancelReason(event.target.value)} />
              <p className="text-sm text-muted-foreground">O cancelamento não pode ser desfeito.</p>
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" size="sm" disabled={saving} onClick={() => setCancelId(null)}>Voltar</Button>
                <Button type="button" variant="destructive" size="sm" disabled={saving} onClick={() => handleCancel(contract.id)}>Confirmar cancelamento</Button>
              </div>
            </div>
          )}
        </section>
      ))}

      {data && data.vehicles.length === 0 && (
        <p className="text-sm text-muted-foreground">Este cliente não possui veículo cadastrado. O veículo é cadastrado pela OS.</p>
      )}

      {available.length > 0 && (
        <form className="space-y-4 border-t pt-4" onSubmit={handleActivate}>
          <div className="space-y-2">
            <Label htmlFor="benefit_vehicle">Veículo</Label>
            <Select value={vehicleId} onValueChange={setVehicleId}>
              <SelectTrigger id="benefit_vehicle"><SelectValue placeholder="Selecione o veículo" /></SelectTrigger>
              <SelectContent>
                {available.map((vehicle) => <SelectItem key={vehicle.id} value={vehicle.id}>{getVehicleLabel(vehicle)}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          {needsDocument && (
            <div className="space-y-2">
              <Label htmlFor="benefit_document">CPF/CNPJ (será salvo no cadastro)</Label>
              <Input id="benefit_document" inputMode="numeric" value={document} onChange={(event: ChangeEvent<HTMLInputElement>) => setDocument(event.target.value)} />
            </div>
          )}
          <div className="space-y-2">
            <Label htmlFor="benefit_date">Data do serviço</Label>
            <Input id="benefit_date" type="date" max={todayInSaoPaulo()} value={serviceDate} onChange={(event: ChangeEvent<HTMLInputElement>) => setServiceDate(event.target.value)} />
          </div>
          <p className="text-sm text-muted-foreground">A validade de 12 meses começa hoje, na ativação.</p>
          <Button type="submit" className="w-full" disabled={saving}>{saving ? 'Ativando...' : 'Ativar benefício'}</Button>
        </form>
      )}
    </div>
  )
}

function BenefitHistory({ uses }: { uses: BenefitUse[] }) {
  if (uses.length === 0) return <p className="text-sm text-muted-foreground">Nenhuma utilização registrada.</p>

  return (
    <ul className="space-y-1 text-sm" aria-label="Histórico de utilização">
      {uses.map((use) => (
        <li key={use.id} className={use.estornado_em ? 'text-muted-foreground' : ''}>
          {formatBenefitDate(use.utilizado_em)} • {use.servico_nome} • {use.os_numero || use.os_id ? `OS #${formatOsNumber(use.os_numero, use.os_id || '')}` : 'OS excluída'}
          {use.estornado_em && ` • Estornado em ${formatBenefitDate(use.estornado_em)} (${use.estorno_motivo})`}
        </li>
      ))}
    </ul>
  )
}

function getAvailableVehicles({ vehicles, contracts }: BenefitData) {
  const active = new Set(contracts.filter((item) => item.situacao === 'ativo').map((item) => item.veiculo_id))
  return vehicles.filter((vehicle) => !active.has(vehicle.id))
}
