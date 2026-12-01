import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

import { applyBenefit, findUnpricedService, getCoveredServiceIds } from '../features/benefits/domain/order-benefit.ts'

const benefit = { remaining: 1, total: 4, validUntil: '2027-12-01', serviceIds: ['alinhamento', 'outro'] }

test('cobre somente serviços participantes e até o saldo', () => {
  assert.deepEqual(getCoveredServiceIds({ serviceIds: ['cambagem', 'alinhamento', 'outro'], benefit, frozenServiceIds: null }), ['alinhamento'])
  assert.deepEqual(getCoveredServiceIds({ serviceIds: ['alinhamento'], benefit: null, frozenServiceIds: null }), [])
})

test('OS finalizada não ganha nem perde gratuidade ao ser editada', () => {
  assert.deepEqual(getCoveredServiceIds({ serviceIds: ['alinhamento'], benefit, frozenServiceIds: [] }), [])
  assert.deepEqual(getCoveredServiceIds({ serviceIds: ['alinhamento'], benefit: null, frozenServiceIds: ['alinhamento'] }), ['alinhamento'])
})

test('zera somente o serviço coberto e concede uma unidade', () => {
  const services = [
    { servico_id: 'alinhamento', valor: '80,00', quantidade: '2' },
    { servico_id: 'cambagem', valor: '50,00', quantidade: '2' },
  ]
  assert.deepEqual(applyBenefit(services, ['alinhamento']), [
    { servico_id: 'alinhamento', valor: '0', quantidade: '1' }, services[1],
  ])
  assert.equal(services[0].valor, '80,00')
})

test('serviço que perdeu o benefício exige valor, e zero explícito é aceito', () => {
  const item = (valor) => [{ servico_id: 'alinhamento', valor }]
  assert.ok(findUnpricedService(item(''), ['alinhamento'], []))
  assert.equal(findUnpricedService(item('0'), ['alinhamento'], []), undefined)
  assert.equal(findUnpricedService(item(''), ['alinhamento'], ['alinhamento']), undefined)
})

test('a OS grava a cobertura junto do status e a migration só acrescenta', async () => {
  const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8')
  const [form, sql] = await Promise.all([read('components/order-form.tsx'), read('script/migration_beneficio_uso_os.sql')])
  assert.match(form, /status,\s+beneficio_servicos: coveredToPersist/)
  assert.doesNotMatch(sql, /drop\s+(table|column)/i)
  assert.match(sql, /for update/)
})
