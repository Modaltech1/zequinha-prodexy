import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

import {
  formatBenefitDate, getCompactPattern, getNamePattern, hasValidDocumentLength, todayInSaoPaulo,
} from '../features/benefits/domain/benefit.ts'
import { buildBenefitContractHtml } from '../features/benefits/print/benefit-contract.ts'

const contract = {
  id: 'c1', numero: 7, veiculo_id: 'v1',
  beneficiario_nome: 'Cliente <Teste>', beneficiario_documento: '12345678901',
  beneficiario_telefone: null, veiculo_descricao: 'Fiat Palio 2010', veiculo_placa: 'ABC1D23',
  texto_versao: 'v1', data_servico: '2026-11-30', assinado_em: '2026-12-01', valido_ate: '2027-12-01',
  usos_total: 4, usos_restantes: 3, situacao: 'ativo',
}
const uses = [{ id: 'u1', contrato_id: 'c1', os_numero: '10', utilizado_em: '2027-03-11T01:00:00Z' }]

test('datas seguem o dia de São Paulo', () => {
  assert.equal(todayInSaoPaulo(new Date('2026-12-02T02:00:00Z')), '2026-12-01')
  assert.equal(formatBenefitDate('2026-12-01'), '01/12/2026')
  assert.equal(formatBenefitDate('2027-03-11T01:00:00Z'), '10/03/2027')
})

test('documento exige tamanho de CPF ou CNPJ', () => {
  assert.equal(hasValidDocumentLength('123.456.789-01'), true)
  assert.equal(hasValidDocumentLength('66.661.649/0001-61'), true)
  assert.equal(hasValidDocumentLength(null), false)
  assert.equal(hasValidDocumentLength('123'), false)
})

test('busca tolera acentos e pontuação e neutraliza curingas', () => {
  assert.equal(getNamePattern('José'), '%j_s_%')
  assert.equal(getCompactPattern('12.3'), '%1%2%3%')
  assert.equal(getNamePattern('r_d'), '%r%d%')
})

test('o contrato sai em uma ou duas vias, preenchido e escapado', () => {
  const one = buildBenefitContractHtml(contract, uses, 1, '/icon.jpg')
  const two = buildBenefitContractHtml(contract, uses, 2, '/icon.jpg')
  assert.equal(one.match(/<main class="sheet">/g).length, 1)
  assert.equal(two.match(/<main class="sheet">/g).length, 2)
  assert.match(one, /Cliente &lt;Teste&gt;/)
  assert.match(one, /123\.456\.789-01/)
  assert.match(one, /10\/03\/2027/)
  assert.equal(one.match(/<span>\dº<\/span>/g).length, 4)
})

test('versão de contrato desconhecida não imprime texto errado', () => {
  assert.throws(() => buildBenefitContractHtml({ ...contract, texto_versao: 'v9' }, [], 1, ''), /desconhecida/)
})

test('a ativação está disponível para admin e colaborador', async () => {
  const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8')
  const [admin, collaborator, nav] = await Promise.all([
    read('app/admin/clientes/page.tsx'), read('app/colaborador/clientes/page.tsx'), read('components/navigation/config.ts'),
  ])
  assert.match(admin, /<BenefitDialog/)
  assert.match(collaborator, /<BenefitCustomersPage/)
  assert.match(nav, /href: '\/colaborador\/clientes'/)
})
