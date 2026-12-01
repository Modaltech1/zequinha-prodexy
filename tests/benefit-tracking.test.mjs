import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

import { buildOrderPrintHtml } from '../components/order-print.ts'
import { summarizeFinancialOrders } from '../features/financial/domain/report.ts'

const order = (status, isBenefit) => ({
  id: crypto.randomUUID(), status, customerId: null, customerName: 'A', responsibleId: null, responsibleName: 'B',
  services: [{ id: 's', name: 'Alinhamento', quantity: 1, total: 0, isBenefit }], products: [],
  serviceTotal: 0, productTotal: 0, baseTotal: 0, labor: 0, additions: 0, discount: 0, finalTotal: 0,
})

test('o financeiro conta somente benefícios de OS finalizadas, sem criar receita', () => {
  const { summary } = summarizeFinancialOrders([
    order('finalizada', true), order('finalizada', false), order('em_andamento', true), order('cancelada', true),
  ])
  assert.equal(summary.benefitUses, 1)
  assert.equal(summary.finalTotal, 0)
})

test('somente a tela do admin oferece o cancelamento', async () => {
  const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8')
  const [admin, collaborator] = await Promise.all([
    read('app/admin/clientes/page.tsx'), read('features/benefits/components/benefit-customers-page.tsx'),
  ])
  assert.match(admin, /canCancel/)
  assert.doesNotMatch(collaborator, /canCancel/)
})

test('a impressão da OS identifica somente o serviço grátis', () => {
  const html = buildOrderPrintHtml({
    id: 'o', numero: '1', status: 'finalizada', valor_total: 50, valor_final: 50, observacoes: null,
    criado_em: '2026-12-01T12:00:00Z', atualizado_em: null, cliente_nome: 'A', cliente_telefone: '',
    veiculo_placa: null, veiculo_marca: null, veiculo_modelo: null, veiculo_ano: null, veiculo_cor: null,
    servicos: [
      { id: '1', nome: 'Alinhamento', valor: 0, quantidade: 1, gratis_beneficio: true },
      { id: '2', nome: 'Cambagem', valor: 50, quantidade: 1 },
    ],
    diagnosticos: [],
  }, '/icon.jpg')
  assert.equal(html.match(/Grátis pelo benefício/g).length, 1)
  assert.match(html, /<td class="money">Grátis<\/td>/)
  assert.match(html, /50,00/)
})

test('a reimpressão ignora usos estornados', async () => {
  const dialog = await readFile(new URL('../features/benefits/components/benefit-dialog.tsx', import.meta.url), 'utf8')
  assert.match(dialog, /contract\.id && !item\.estornado_em/)
})
