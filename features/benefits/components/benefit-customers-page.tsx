'use client'

import { useEffect, useState } from 'react'
import { Button, Card, CardContent, CardHeader } from '@prodexy/ui'
import { Gift } from 'lucide-react'
import { AdminPage, AdminPageHeader } from '@/components/admin-page'
import { ListSearch, ListState } from '@/components/list-toolbar'
import { searchBenefitCustomers } from '@/features/benefits/client/benefit-api'
import { BenefitDialog } from '@/features/benefits/components/benefit-dialog'
import { compactText, formatDocument, type BenefitCustomer } from '@/features/benefits/domain/benefit'

const MIN_SEARCH_LENGTH = 3

export function BenefitCustomersPage() {
  const [term, setTerm] = useState('')
  const [customers, setCustomers] = useState<BenefitCustomer[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [selected, setSelected] = useState<BenefitCustomer | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const canSearch = compactText(term).length >= MIN_SEARCH_LENGTH

  useEffect(() => {
    setError(null)
    if (!canSearch) {
      setCustomers([])
      setLoading(false)
      return
    }

    let current = true
    setLoading(true)
    const timer = setTimeout(() => {
      searchBenefitCustomers(term)
        .then((result) => { if (current) setCustomers(result) })
        .catch((err) => {
          console.error('Erro ao buscar clientes', err)
          if (!current) return
          setCustomers([])
          setError('Não foi possível buscar os clientes. Tente novamente.')
        })
        .finally(() => { if (current) setLoading(false) })
    }, 300)

    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [term, canSearch, reloadKey])

  return (
    <AdminPage>
      <AdminPageHeader title="Clientes" description="Pesquise um cliente para ativar ou consultar o benefício." />
      <Card>
        <CardHeader>
          <ListSearch value={term} onChange={setTerm} placeholder="Buscar por nome, CPF, telefone ou placa..." />
        </CardHeader>
        <CardContent className="space-y-3">
          {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
          <ListState
            loading={loading}
            loadingText="Buscando clientes..."
            empty={!error && customers.length === 0}
            emptyText={canSearch ? 'Nenhum cliente encontrado.' : 'Digite pelo menos 3 caracteres para buscar.'}
          />
          {!loading && customers.map((customer) => (
            <div key={customer.id} className="flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="font-semibold">{customer.nome}</p>
                <p className="text-sm text-muted-foreground">
                  {[customer.telefone, customer.cpf_cnpj && formatDocument(customer.cpf_cnpj)].filter(Boolean).join(' • ')}
                </p>
              </div>
              <Button variant="outline" size="sm" className="gap-2" onClick={() => setSelected(customer)}>
                <Gift className="h-4 w-4" /> Benefício
              </Button>
            </div>
          ))}
        </CardContent>
      </Card>
      <BenefitDialog customer={selected} onClose={() => setSelected(null)} onCustomerChanged={() => setReloadKey((key) => key + 1)} />
    </AdminPage>
  )
}
