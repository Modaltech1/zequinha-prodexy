import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8')

test('a base do benefício é aditiva e não interfere na OS', async () => {
  const sql = await read('script/migration_beneficio_alinhamento.sql')
  assert.doesNotMatch(sql, /drop\s+(table|column)|create\s+(or replace )?trigger/i)
  assert.doesNotMatch(sql, /alter table public\.orde(m|ns)_/i)
  assert.match(sql, /participa_beneficio boolean not null default false/)
})

test('o contrato só pode ser escrito pelas funções com regras', async () => {
  const sql = await read('script/migration_beneficio_alinhamento.sql')
  assert.doesNotMatch(sql, /grant (insert|update|delete|all)/i)
  assert.match(sql, /interval '12 months'/)
  assert.match(sql, /usos_total smallint not null default 4/)
  assert.match(sql, /\(os_id, servico_id\)\s+where estornado_em is null/)
  assert.match(sql, /beneficio_papel_atual\(\) is distinct from 'admin'/)
})

test('Serviços lê, grava e identifica a participação no benefício', async () => {
  const [page, dialog] = await Promise.all([
    read('app/admin/servicos/page.tsx'),
    read('components/servico-dialog.tsx'),
  ])
  assert.match(page, /periodicidade_meses, participa_beneficio'/)
  assert.match(page, /servico\.participa_beneficio &&/)
  assert.match(dialog, /participa_beneficio: participaBeneficio/)
})
