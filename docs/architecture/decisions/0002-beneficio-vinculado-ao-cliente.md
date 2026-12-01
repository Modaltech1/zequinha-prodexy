# ADR 0002: Benefício ativado no cliente e vinculado ao veículo

- Estado: aceito
- Data: 2026-12-01

## Contexto

O contrato de benefício concede 4 alinhamentos em 12 meses para um veículo. O fluxo da OS não pode ganhar etapas.

## Decisão

- A equipe ativa o benefício no cadastro do cliente, sem depender de uma OS.
- O contrato guarda cópia dos dados assinados e possui saldo único de 4 usos.
- Os serviços participantes são marcados em Serviços por `participa_beneficio`.
- Ativação e cancelamento ocorrem por funções no banco; as tabelas são somente leitura para os usuários.
- A impressão (1 ou 2 vias) é opcional e independente da gestão do saldo.

## Entrega por blocos (execução / validação do Responsável)

Cada bloco só começa após confirmação explícita do Responsável.

- [x] / [x] 1. Banco, regras de ativação e marcação nos serviços (código aceito; migration ainda não aplicada)
- [x] / [x] 2. Ativação no cliente (admin e colaborador) e impressão
- [x] / [x] 3. Gratuidade e contagem automática na OS
- [x] / [ ] 4. Acompanhamento, histórico e financeiro

## Consequências

- Aplicar `script/migration_beneficio_alinhamento.sql` e depois `script/migration_beneficio_uso_os.sql`, ambas antes do deploy do código.
- `beneficio_servicos` é gravado junto com o status da OS; um trigger consome ou estorna o saldo na mesma transação.
- OS já finalizada não ganha nem perde gratuidade ao ser editada.
- Cliente ou veículo com contrato não pode ser excluído.
- Excluir uma OS preserva o uso no histórico; o trigger estorna o saldo.
